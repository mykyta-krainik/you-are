import { SCORING } from '@you-are/shared';
import { describe, expect, it } from 'vitest';
import { scorecardRows } from './scorecard-rows';

describe('scorecardRows', () => {
  it('lists cash, morale and reputation with their values', () => {
    const rows = scorecardRows({ cash: SCORING.min, morale: 50, reputation: SCORING.max }, null);
    expect(rows.map(({ label, value }) => ({ label, value }))).toEqual([
      { label: 'Cash', value: 0 },
      { label: 'Morale', value: 50 },
      { label: 'Reputation', value: 100 },
    ]);
  });

  it('shows last-round changes with a sign, a direction and words for screen readers', () => {
    const rows = scorecardRows({ cash: 54, morale: 47, reputation: 50 }, { cash: 4, morale: -3, reputation: 0 });
    expect(rows.map((row) => row.change)).toEqual([
      { delta: 4, text: '+4', spoken: 'up 4', trend: 'up' },
      { delta: -3, text: '−3', spoken: 'down 3', trend: 'down' },
      { delta: 0, text: '±0', spoken: 'no change', trend: 'flat' },
    ]);
  });

  it('shows no changes when there are no deltas', () => {
    expect(scorecardRows({ cash: 50, morale: 50, reputation: 50 }, null).map((row) => row.change)).toEqual([
      null,
      null,
      null,
    ]);
  });

  it('flags a score that one worst-case round could push to the loss threshold', () => {
    const edge = SCORING.lossThreshold + SCORING.deltaCap;
    const rows = scorecardRows({ cash: edge, morale: edge + 1, reputation: SCORING.lossThreshold }, null);
    expect(rows.map((row) => row.atRisk)).toEqual([true, false, true]);
  });
});
