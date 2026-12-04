import { SCORING } from '@you-are/shared';
import { describe, expect, it } from 'vitest';
import { scorecardRows } from './scorecard-rows';

describe('scorecardRows', () => {
  it('lists cash, morale and reputation with their values and bar fill', () => {
    const rows = scorecardRows({ cash: SCORING.min, morale: 50, reputation: SCORING.max }, null);
    expect(rows.map(({ label, value, percent }) => ({ label, value, percent }))).toEqual([
      { label: 'Cash', value: 0, percent: 0 },
      { label: 'Morale', value: 50, percent: 50 },
      { label: 'Reputation', value: 100, percent: 100 },
    ]);
  });

  it('shows last-round changes with a sign and a direction', () => {
    const rows = scorecardRows({ cash: 54, morale: 47, reputation: 50 }, { cash: 4, morale: -3, reputation: 0 });
    expect(rows.map((row) => row.change)).toEqual([
      { delta: 4, text: '+4', trend: 'up' },
      { delta: -3, text: '−3', trend: 'down' },
      { delta: 0, text: '±0', trend: 'flat' },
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
