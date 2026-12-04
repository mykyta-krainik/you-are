import type {
  Lang,
  ScoreDeltas,
  Scores,
  StoryId,
  StoryStatus,
  TurnId,
  TurningPoint,
  UserId,
} from '@you-are/shared';
import { DomainError } from './errors';

type StoryBase = {
  id: StoryId;
  userId: UserId;
  lang: Lang;
  /** The article the facts come from; English after a short-article fallback. */
  wikiLang: Lang;
  pageId: number;
  leaderName: string;
  turningPoint: TurningPoint;
  summary: string;
  createdAt: Date;
  updatedAt: Date;
};

/** Realistic stories carry scores and can end; endless stories have no scores and stay active. */
export type StoryRecord = StoryBase &
  ({ mode: 'realistic'; scores: Scores; status: StoryStatus } | { mode: 'endless'; scores: null; status: 'active' });

type TurnBase = { id: TurnId; storyId: StoryId; round: number; decision: string | null; createdAt: Date };

export type TurnRecord = TurnBase &
  (
    | { status: 'done'; narrative: string; scoreDeltas: ScoreDeltas | null }
    | { status: 'generating' | 'failed'; narrative: null; scoreDeltas: null }
  );

/** Held in `users.generating_until`; the expiry doubles as the token that proves ownership. */
export type GenerationLease = { userId: UserId; until: Date };

export const GENERATION_LOCK_MS = 90_000;

/**
 * A decision answers the latest turn: it must exist, be done, still be open, and belong to an
 * active story. A duplicate or stale submission names an older round and gets `wrong_round`.
 */
export function assertCanDecide(story: StoryRecord, latest: TurnRecord | undefined, round: number): void {
  if (story.status !== 'active') throw new DomainError('wrong_round', 'This story has ended');
  if (!latest || latest.round !== round) throw new DomainError('wrong_round', `Round ${round} is not open`);
  if (latest.status === 'generating') {
    throw new DomainError('generation_in_progress', 'This round is still being written');
  }
  if (latest.status === 'failed') throw new DomainError('wrong_round', 'Retry the failed round first');
  if (latest.decision !== null) throw new DomainError('wrong_round', `Round ${round} already has a decision`);
}

/** Only the latest turn can be retried, and only when it failed or was left generating. */
export function assertCanRetry(latest: TurnRecord | undefined, round: number): void {
  if (!latest || latest.round !== round || latest.status === 'done') {
    throw new DomainError('wrong_round', `Round ${round} has nothing to retry`);
  }
}
