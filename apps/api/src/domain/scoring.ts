import {
  SCORE_NAMES,
  SCORING,
  type ScoreDeltas,
  type ScoreName,
  type Scores,
  type StoryStatus,
} from '@you-are/shared';

/** Score changes as the model proposed them; any number, possibly out of range or fractional. */
export type ProposedDeltas = Record<ScoreName, number>;

export type RoundOutcome = {
  scores: Scores;
  /** The change actually applied to each score, after both caps. */
  deltas: ScoreDeltas;
  status: StoryStatus;
};

export const START_SCORES: Scores = { cash: SCORING.start, morale: SCORING.start, reputation: SCORING.start };

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

function mapScores(fn: (name: ScoreName) => number): Scores {
  return Object.fromEntries(SCORE_NAMES.map((name) => [name, fn(name)])) as Scores;
}

/**
 * Settles one realistic round. The model only proposes; the server caps each change at
 * +-deltaCap, keeps each score in 0-100, and decides the result: any score at or below the
 * loss threshold loses, even on the winning round; surviving round `winRounds` wins.
 */
export function applyDeltas(scores: Scores, proposed: ProposedDeltas, round: number): RoundOutcome {
  const next = mapScores((name) =>
    clamp(scores[name] + clamp(Math.round(proposed[name]), -SCORING.deltaCap, SCORING.deltaCap), SCORING.min, SCORING.max),
  );
  const deltas = mapScores((name) => next[name] - scores[name]);
  const lost = SCORE_NAMES.some((name) => next[name] <= SCORING.lossThreshold);
  const status: StoryStatus = lost ? 'lost' : round >= SCORING.winRounds ? 'won' : 'active';
  return { scores: next, deltas, status };
}

export type Scorecard = { mode: 'realistic'; scores: Scores } | { mode: 'endless'; scores: null };

/**
 * The story's totals after a turn. Endless stories have no scores and never end; the
 * realistic opening (no deltas requested) leaves the scores as they are.
 */
export function settleRound(
  card: Scorecard,
  proposed: ProposedDeltas | null,
  round: number,
): { scores: Scores | null; deltas: ScoreDeltas | null; status: StoryStatus } {
  if (card.mode === 'endless') return { scores: null, deltas: null, status: 'active' };
  if (!proposed) return { scores: card.scores, deltas: null, status: 'active' };
  return applyDeltas(card.scores, proposed, round);
}
