import { SCORING, type Lang, type Mode, type Scores, type TurningPoint } from '@you-are/shared';

/** A finished turn as the model sees it in later prompts. */
export type PastTurn = { round: number; narrative: string; decision: string | null };

/** Everything one story turn is generated from. Built by the server; the model never sees raw DB rows. */
export type TurnContext = {
  /** Story language: narrative and summary are written in it. */
  lang: Lang;
  leaderName: string;
  turningPoint: TurningPoint;
  /** Article excerpt the story may draw on, in the source article's language. */
  facts: string;
  mode: Mode;
  /** The round being generated; 0 is the opening scenario. */
  round: number;
  /** Current totals before this round; null in endless mode. */
  scores: Scores | null;
  /** Running summary from the previous turn's metadata; empty before round 1. */
  summary: string;
  /** Up to the last 3 finished turns, oldest first. */
  recentTurns: PastTurn[];
  /** Untrusted user text answering round - 1; null for the opening scenario. */
  decision: string | null;
  /** The 10th decision in realistic mode: close the story with no new dilemma. */
  isFinalRound: boolean;
};

export const RECENT_TURNS_IN_CONTEXT = 3;

/** Score changes are requested only for consequences of a decision in realistic mode. */
export function requestsScoreDeltas(context: Pick<TurnContext, 'mode' | 'round'>): boolean {
  return context.mode === 'realistic' && context.round > 0;
}

export function isFinalRound(mode: Mode, round: number): boolean {
  return mode === 'realistic' && round === SCORING.winRounds;
}
