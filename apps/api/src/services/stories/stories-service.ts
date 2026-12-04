import type {
  CreateStoryRequest,
  DecisionRequest,
  RetryRequest,
  Story,
  StoryId,
  StoryListItem,
  StoryListResponse,
  StoryResponse,
  StreamEvent,
  Turn,
  UserId,
} from '@you-are/shared';
import { relevantFacts } from '../../domain/article-text';
import { DomainError } from '../../domain/errors';
import { settleRound, START_SCORES } from '../../domain/scoring';
import {
  assertCanDecide,
  assertCanRetry,
  GENERATION_LOCK_MS,
  type GenerationLease,
  type StoryRecord,
  type TurnRecord,
} from '../../domain/story';
import { endStream, initialParserState, pushChunk } from '../../domain/stream-parser';
import {
  isFinalRound,
  RECENT_TURNS_IN_CONTEXT,
  requestsScoreDeltas,
  type TurnContext,
} from '../../domain/turn-context';
import { parseTurnMeta } from '../../domain/turn-meta';
import type { LlmGateway } from '../../integrations/llm/fallback';
import type { GenerationLocksRepository } from '../../repositories/generation-locks-repository';
import type { StoriesRepository } from '../../repositories/stories-repository';
import type { WikiRepository } from '../../repositories/wiki-repository';
import type { ArticleStore } from '../articles';
import type { Logger } from '../logger';

export type StoriesServiceDeps = {
  repo: StoriesRepository;
  locks: GenerationLocksRepository;
  wikiRepo: WikiRepository;
  articles: ArticleStore;
  llmFor: (userId: UserId) => LlmGateway;
  now: () => Date;
  log: Logger;
};

/** Everything a turn is generated from that comes from the story itself. */
type StoryFrame = Pick<StoryRecord, 'lang' | 'leaderName' | 'turningPoint' | 'mode' | 'scores' | 'summary'>;

const iso = (date: Date) => date.toISOString();

function toStoryDto(story: StoryRecord): Story {
  const base = {
    id: story.id,
    lang: story.lang,
    wikiLang: story.wikiLang,
    pageId: story.pageId,
    leaderName: story.leaderName,
    turningPoint: story.turningPoint,
    createdAt: iso(story.createdAt),
    updatedAt: iso(story.updatedAt),
  };
  return story.mode === 'realistic'
    ? { ...base, mode: 'realistic', status: story.status, scores: story.scores }
    : { ...base, mode: 'endless', status: 'active', scores: null };
}

function toTurnDto(turn: TurnRecord): Turn {
  const base = { id: turn.id, round: turn.round, decision: turn.decision, createdAt: iso(turn.createdAt) };
  return turn.status === 'done'
    ? { ...base, status: 'done', narrative: turn.narrative, scoreDeltas: turn.scoreDeltas }
    : { ...base, status: turn.status, narrative: null, scoreDeltas: null };
}

/** Public SSE error for a failed generation; internal messages never reach the client. */
function toStreamError(error: unknown): Extract<StreamEvent, { event: 'error' }>['data'] {
  if (error instanceof DomainError) return { code: error.code, message: error.message, retryable: true };
  return { code: 'upstream_failed', message: 'The story could not be written, retry this round', retryable: true };
}

export function createStoriesService({ repo, locks, wikiRepo, articles, llmFor, now, log }: StoriesServiceDeps) {
  async function findOwned(userId: UserId, storyId: StoryId) {
    const found = await repo.findOwned(userId, storyId);
    if (!found) throw new DomainError('not_found', 'Story not found');
    return found;
  }

  /** Article passage around the turning point; the evidence alone if the article is gone. */
  async function factsFor(story: Pick<StoryRecord, 'wikiLang' | 'pageId' | 'turningPoint'>): Promise<string> {
    const article = await articles.get(story.wikiLang, { pageId: story.pageId }, { allowStale: true });
    return article ? relevantFacts(article.extract, story.turningPoint.evidence) : story.turningPoint.evidence;
  }

  function contextFor(
    frame: StoryFrame,
    turns: TurnRecord[],
    round: number,
    decision: string | null,
    facts: string,
  ): TurnContext {
    const recentTurns = turns
      .filter((turn) => turn.round < round && turn.status === 'done')
      .slice(-RECENT_TURNS_IN_CONTEXT)
      // The decision answering the previous round is sent once, as `decision`.
      .map((turn) => ({
        round: turn.round,
        narrative: turn.narrative ?? '',
        decision: turn.round === round - 1 ? null : turn.decision,
      }));
    return {
      lang: frame.lang,
      leaderName: frame.leaderName,
      turningPoint: frame.turningPoint,
      facts,
      mode: frame.mode,
      round,
      scores: frame.scores,
      summary: frame.summary,
      recentTurns,
      decision,
      isFinalRound: isFinalRound(frame.mode, round),
    };
  }

  /**
   * SPEC section 8, steps 2-4: take the per-user lock, admit the first provider request
   * (a rate limit is still a plain 429 here), then persist the `generating` turn. Returns the
   * event stream that runs steps 5-7. Any failure before that releases the lock.
   */
  async function startGeneration(
    userId: UserId,
    context: TurnContext,
    persist: () => Promise<{ story: StoryRecord; turn: TurnRecord }>,
  ): Promise<AsyncIterable<StreamEvent>> {
    const at = now();
    const lease = await locks.acquire(userId, new Date(at.getTime() + GENERATION_LOCK_MS), at);
    if (!lease) throw new DomainError('generation_in_progress', 'Another round is being written, try again shortly');
    try {
      const llm = llmFor(userId);
      const chunks = await llm.streamTurn(context);
      const { story, turn } = await persist();
      return runGeneration(lease, llm, story, turn, context, chunks);
    } catch (error) {
      await locks.release(lease);
      throw error;
    }
  }

  /**
   * Steps 5-7. Runs to the end even when nobody reads the events any more (client gone):
   * the caller keeps iterating, and nothing here is tied to the HTTP request.
   */
  async function* runGeneration(
    lease: GenerationLease,
    llm: LlmGateway,
    story: StoryRecord,
    turn: TurnRecord,
    context: TurnContext,
    chunks: AsyncIterable<string>,
  ): AsyncGenerator<StreamEvent> {
    try {
      yield { event: 'start', data: { storyId: story.id, turnId: turn.id, round: turn.round } };
      try {
        let parser = initialParserState;
        let narrative = '';
        for await (const chunk of chunks) {
          const step = pushChunk(parser, chunk);
          parser = step.state;
          if (step.emit) {
            narrative += step.emit;
            yield { event: 'delta', data: { text: step.emit } };
          }
        }
        const end = endStream(parser);
        if (end.emit) {
          narrative += end.emit;
          yield { event: 'delta', data: { text: end.emit } };
        }
        narrative = narrative.trim();
        if (!narrative) throw new DomainError('upstream_failed', 'The story generator returned no text, retry this round');

        const wantsDeltas = requestsScoreDeltas(context);
        const meta =
          parseTurnMeta(end.meta, wantsDeltas) ??
          parseTurnMeta(await llm.repairMeta({ context, narrative, invalidMeta: end.meta }), wantsDeltas);
        if (!meta) throw new DomainError('upstream_failed', 'The story generator returned invalid data, retry this round');

        const settled = settleRound(story, meta.scoreDeltas, context.round);
        const saved = await repo.finishTurn(lease, {
          turnId: turn.id,
          narrative,
          scoreDeltas: settled.deltas,
          story: { id: story.id, scores: settled.scores, summary: meta.summary, status: settled.status },
        });
        if (!saved) {
          yield {
            event: 'error',
            data: { code: 'generation_in_progress', message: 'A newer attempt replaced this round', retryable: false },
          };
          return;
        }
        yield { event: 'done', data: { scores: settled.scores, scoreDeltas: settled.deltas, status: settled.status } };
      } catch (error) {
        log.warn({ err: error, storyId: story.id, round: turn.round }, 'story generation failed');
        await repo.failTurn(lease, turn.id);
        yield { event: 'error', data: toStreamError(error) };
      }
    } finally {
      await locks.release(lease);
    }
  }

  return {
    async list(userId: UserId): Promise<StoryListResponse> {
      const rows = await repo.listByUser(userId);
      return {
        stories: rows.map((row): StoryListItem => {
          const base = {
            id: row.id,
            lang: row.lang,
            leaderName: row.leaderName,
            turningPointTitle: row.turningPoint.title,
            decisionCount: row.decisionCount,
            createdAt: iso(row.createdAt),
            updatedAt: iso(row.updatedAt),
          };
          return row.mode === 'realistic'
            ? { ...base, mode: 'realistic', status: row.status, scores: row.scores }
            : { ...base, mode: 'endless', status: 'active', scores: null };
        }),
      };
    },

    async get(userId: UserId, storyId: StoryId): Promise<StoryResponse> {
      const { story, turns } = await findOwned(userId, storyId);
      return { story: toStoryDto(story), turns: turns.map(toTurnDto) };
    },

    /** Starts a story from a cached turning point; the client sends only IDs (SPEC section 7). */
    async create(userId: UserId, request: CreateStoryRequest): Promise<AsyncIterable<StreamEvent>> {
      const { lang, wikiLang, pageId, turningPointId, mode } = request;
      const cached = await wikiRepo.findTurningPoints({ wikiLang, pageId, lang });
      const turningPoint = cached?.items.find((item) => item.id === turningPointId);
      if (!cached || !turningPoint) {
        throw new DomainError('not_found', 'Turning point not found, load the turning points first');
      }
      const picked = await articles.get(wikiLang, { pageId }, { allowStale: true });
      if (!picked) throw new DomainError('not_found', 'No Wikipedia article with that ID');

      const draft = {
        userId,
        lang,
        wikiLang: cached.source.wikiLang,
        pageId: cached.source.pageId,
        leaderName: picked.title,
        turningPoint,
        mode,
        scores: mode === 'realistic' ? START_SCORES : null,
      };
      const context = contextFor({ ...draft, summary: '' }, [], 0, null, await factsFor(draft));
      return startGeneration(userId, context, () => repo.createWithOpening(draft));
    },

    /** Saves the decision on `round` and streams round + 1. */
    async decide(userId: UserId, storyId: StoryId, { round, decision }: DecisionRequest) {
      const { story, turns } = await findOwned(userId, storyId);
      assertCanDecide(story, turns.at(-1), round);
      const context = contextFor(story, turns, round + 1, decision, await factsFor(story));
      return startGeneration(userId, context, async () => {
        const turn = await repo.openNextTurn(story.id, round, decision);
        if (!turn) throw new DomainError('wrong_round', `Round ${round} already has a decision`);
        return { story, turn };
      });
    },

    /** Regenerates the latest turn when it failed, or when it was left `generating` past the lock. */
    async retry(userId: UserId, storyId: StoryId, { round }: RetryRequest) {
      const { story, turns } = await findOwned(userId, storyId);
      assertCanRetry(turns.at(-1), round);
      const decision = turns.find((turn) => turn.round === round - 1)?.decision ?? null;
      const context = contextFor(story, turns, round, decision, await factsFor(story));
      return startGeneration(userId, context, async () => {
        const turn = await repo.reopenTurn(story.id, round);
        if (!turn) throw new DomainError('wrong_round', `Round ${round} has nothing to retry`);
        return { story, turn };
      });
    },
  };
}

export type StoriesService = ReturnType<typeof createStoriesService>;
