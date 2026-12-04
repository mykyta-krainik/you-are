import { and, asc, count, desc, eq, inArray, isNotNull, isNull, sql, TransactionRollbackError } from 'drizzle-orm';
import type {
  Lang,
  Mode,
  ScoreDeltas,
  Scores,
  StoryId,
  StoryStatus,
  TurnId,
  TurningPoint,
  UserId,
} from '@you-are/shared';
import type { GenerationLease, StoryRecord, TurnRecord } from '../domain/story';
import type { Db } from './db';
import { stories, turns, users } from './schema';

export type NewStory = {
  userId: UserId;
  lang: Lang;
  wikiLang: Lang;
  pageId: number;
  leaderName: string;
  turningPoint: TurningPoint;
  mode: Mode;
  scores: Scores | null;
};

export type StoryListRecord = StoryRecord & { decisionCount: number };

/** The result of a finished turn; story fields are the new totals. */
export type TurnResult = {
  turnId: TurnId;
  narrative: string;
  scoreDeltas: ScoreDeltas | null;
  story: { id: StoryId; scores: Scores | null; summary: string; status: StoryStatus };
};

export interface StoriesRepository {
  listByUser(userId: UserId): Promise<StoryListRecord[]>;
  /** Null when the story does not exist or belongs to someone else. Turns are in round order. */
  findOwned(userId: UserId, storyId: StoryId): Promise<{ story: StoryRecord; turns: TurnRecord[] } | null>;
  /** Inserts the story and its round-0 turn as `generating`, in one transaction. */
  createWithOpening(story: NewStory): Promise<{ story: StoryRecord; turn: TurnRecord }>;
  /**
   * Saves the decision on turn `round` and inserts turn `round + 1` as `generating`, in one
   * transaction. Null when that round already has a decision or a next turn.
   */
  openNextTurn(storyId: StoryId, round: number, decision: string): Promise<TurnRecord | null>;
  /** Puts a failed or stale turn back to `generating`; null when it is neither. */
  reopenTurn(storyId: StoryId, round: number): Promise<TurnRecord | null>;
  /** Saves a finished turn and the story totals; false when the lease was lost to a newer generation. */
  finishTurn(lease: GenerationLease, result: TurnResult): Promise<boolean>;
  /** Marks a turn failed, keeping the decision that led to it; false when the lease was lost. */
  failTurn(lease: GenerationLease, turnId: TurnId): Promise<boolean>;
}

type StoryRow = typeof stories.$inferSelect;
type TurnRow = typeof turns.$inferSelect;

/** Parses a row into the record union; the table's check constraints make the mismatch unreachable. */
function toStory(row: StoryRow): StoryRecord {
  const base = {
    id: row.id,
    userId: row.userId,
    lang: row.lang,
    wikiLang: row.wikiLang,
    pageId: row.pageId,
    leaderName: row.leaderName,
    turningPoint: row.turningPoint,
    summary: row.summary,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
  if (row.mode === 'realistic' && row.scores) return { ...base, mode: 'realistic', scores: row.scores, status: row.status };
  if (row.mode === 'endless' && row.status === 'active') return { ...base, mode: 'endless', scores: null, status: 'active' };
  throw new Error(`story ${row.id} violates the mode invariants`);
}

function toTurn(row: TurnRow): TurnRecord {
  const base = { id: row.id, storyId: row.storyId, round: row.round, decision: row.decision, createdAt: row.createdAt };
  return row.status === 'done'
    ? { ...base, status: 'done', narrative: row.narrative ?? '', scoreDeltas: row.scoreDeltas }
    : { ...base, status: row.status, narrative: null, scoreDeltas: null };
}

type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

/** Locks the user row and checks the lease still holds; a newer generation replaces the expiry. */
async function holdsLease(tx: Tx, lease: GenerationLease): Promise<boolean> {
  const [row] = await tx
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.id, lease.userId), eq(users.generatingUntil, lease.until)))
    .for('update');
  return Boolean(row);
}

export function createStoriesRepository(db: Db): StoriesRepository {
  return {
    async listByUser(userId) {
      const decisionCount = db
        .select({ storyId: turns.storyId, n: count().as('n') })
        .from(turns)
        .where(isNotNull(turns.decision))
        .groupBy(turns.storyId)
        .as('decision_count');
      const rows = await db
        .select({ story: stories, n: decisionCount.n })
        .from(stories)
        .leftJoin(decisionCount, eq(decisionCount.storyId, stories.id))
        .where(eq(stories.userId, userId))
        .orderBy(desc(stories.updatedAt));
      return rows.map(({ story, n }) => ({ ...toStory(story), decisionCount: Number(n ?? 0) }));
    },

    async findOwned(userId, storyId) {
      const [story] = await db
        .select()
        .from(stories)
        .where(and(eq(stories.id, storyId), eq(stories.userId, userId)));
      if (!story) return null;
      const rows = await db.select().from(turns).where(eq(turns.storyId, storyId)).orderBy(asc(turns.round));
      return { story: toStory(story), turns: rows.map(toTurn) };
    },

    async createWithOpening(input) {
      return db.transaction(async (tx) => {
        const [story] = await tx.insert(stories).values(input).returning();
        if (!story) throw new Error('story insert returned no row');
        const [turn] = await tx.insert(turns).values({ storyId: story.id, round: 0 }).returning();
        if (!turn) throw new Error('turn insert returned no row');
        return { story: toStory(story), turn: toTurn(turn) };
      });
    },

    async openNextTurn(storyId, round, decision) {
      return db.transaction(async (tx) => {
        const [answered] = await tx
          .update(turns)
          .set({ decision })
          .where(
            and(eq(turns.storyId, storyId), eq(turns.round, round), eq(turns.status, 'done'), isNull(turns.decision)),
          )
          .returning({ id: turns.id });
        if (!answered) return null;
        const [next] = await tx
          .insert(turns)
          .values({ storyId, round: round + 1 })
          .onConflictDoNothing()
          .returning();
        if (!next) {
          tx.rollback();
          return null;
        }
        await tx.update(stories).set({ updatedAt: sql`now()` }).where(eq(stories.id, storyId));
        return toTurn(next);
      }).catch((error: unknown) => {
        if (error instanceof TransactionRollbackError) return null;
        throw error;
      });
    },

    async reopenTurn(storyId, round) {
      const [row] = await db
        .update(turns)
        .set({ status: 'generating', narrative: null, scoreDeltas: null })
        .where(and(eq(turns.storyId, storyId), eq(turns.round, round), inArray(turns.status, ['failed', 'generating'])))
        .returning();
      return row ? toTurn(row) : null;
    },

    async finishTurn(lease, result) {
      return db.transaction(async (tx) => {
        if (!(await holdsLease(tx, lease))) return false;
        const [turn] = await tx
          .update(turns)
          .set({ status: 'done', narrative: result.narrative, scoreDeltas: result.scoreDeltas })
          .where(and(eq(turns.id, result.turnId), eq(turns.status, 'generating')))
          .returning({ id: turns.id });
        if (!turn) return false;
        const { id, ...totals } = result.story;
        await tx
          .update(stories)
          .set({ ...totals, updatedAt: sql`now()` })
          .where(eq(stories.id, id));
        return true;
      });
    },

    async failTurn(lease, turnId) {
      return db.transaction(async (tx) => {
        if (!(await holdsLease(tx, lease))) return false;
        const [turn] = await tx
          .update(turns)
          .set({ status: 'failed' })
          .where(and(eq(turns.id, turnId), eq(turns.status, 'generating')))
          .returning({ id: turns.id });
        return Boolean(turn);
      });
    },
  };
}
