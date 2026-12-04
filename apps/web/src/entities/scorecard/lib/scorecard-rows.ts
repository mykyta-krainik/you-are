import { SCORE_NAMES, SCORING, type ScoreDeltas, type ScoreName, type Scores } from '@you-are/shared';

export type Trend = 'up' | 'down' | 'flat';

export type ScoreRow = {
  name: ScoreName;
  label: string;
  value: number;
  /** Bar fill from 0 to 100. */
  percent: number;
  /** Last round's change; null when there is none to show (round 0, or the summary). */
  change: { delta: number; text: string; trend: Trend } | null;
  /** A single worst-case round could take this score to the loss threshold. */
  atRisk: boolean;
};

const LABELS: Record<ScoreName, string> = { cash: 'Cash', morale: 'Morale', reputation: 'Reputation' };

function describeChange(delta: number): NonNullable<ScoreRow['change']> {
  if (delta > 0) return { delta, text: `+${delta}`, trend: 'up' };
  if (delta < 0) return { delta, text: `−${-delta}`, trend: 'down' };
  return { delta, text: '±0', trend: 'flat' };
}

export function scorecardRows(scores: Scores, deltas: ScoreDeltas | null): ScoreRow[] {
  return SCORE_NAMES.map((name) => {
    const value = scores[name];
    return {
      name,
      label: LABELS[name],
      value,
      percent: ((value - SCORING.min) / (SCORING.max - SCORING.min)) * 100,
      change: deltas ? describeChange(deltas[name]) : null,
      atRisk: value - SCORING.deltaCap <= SCORING.lossThreshold,
    };
  });
}
