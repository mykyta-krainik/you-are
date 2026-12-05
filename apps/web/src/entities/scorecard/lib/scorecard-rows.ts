import { SCORE_NAMES, SCORING, type ScoreDeltas, type ScoreName, type Scores } from '@you-are/shared';

export type Trend = 'up' | 'down' | 'flat';

export type ScoreRow = {
  name: ScoreName;
  label: string;
  value: number;
  /** Last round's change; null when there is none to show (round 0, or the summary). */
  change: { delta: number; text: string; spoken: string; trend: Trend } | null;
  /** A single worst-case round could take this score to the loss threshold. */
  atRisk: boolean;
};

export const SCORE_LABELS: Record<ScoreName, string> = { cash: 'Cash', morale: 'Morale', reputation: 'Reputation' };

function describeChange(delta: number): NonNullable<ScoreRow['change']> {
  if (delta > 0) return { delta, text: `+${delta}`, spoken: `up ${delta}`, trend: 'up' };
  if (delta < 0) return { delta, text: `−${-delta}`, spoken: `down ${-delta}`, trend: 'down' };
  return { delta, text: '±0', spoken: 'no change', trend: 'flat' };
}

export function scorecardRows(scores: Scores, deltas: ScoreDeltas | null): ScoreRow[] {
  return SCORE_NAMES.map((name) => {
    const value = scores[name];
    return {
      name,
      label: SCORE_LABELS[name],
      value,
      change: deltas ? describeChange(deltas[name]) : null,
      atRisk: value - SCORING.deltaCap <= SCORING.lossThreshold,
    };
  });
}
