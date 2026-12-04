import { describe, expect, it } from 'vitest';
import { applyDeltas, settleRound, START_SCORES } from './scoring';

const scores = (cash: number, morale: number, reputation: number) => ({ cash, morale, reputation });

describe('applyDeltas', () => {
  it('caps each proposed change at 20 in either direction', () => {
    const outcome = applyDeltas(START_SCORES, { cash: 45, morale: -45, reputation: 7 }, 1);
    expect(outcome.scores).toEqual(scores(70, 30, 57));
    expect(outcome.deltas).toEqual({ cash: 20, morale: -20, reputation: 7 });
  });

  it('keeps scores within 0-100 and reports the change actually applied', () => {
    const outcome = applyDeltas(scores(95, 50, 50), { cash: 20, morale: 0, reputation: 0 }, 1);
    expect(outcome.scores.cash).toBe(100);
    expect(outcome.deltas.cash).toBe(5);
    const floor = applyDeltas(scores(5, 50, 50), { cash: -20, morale: 0, reputation: 0 }, 1);
    expect(floor.scores.cash).toBe(0);
    expect(floor.deltas.cash).toBe(-5);
  });

  it('rounds fractional proposals to whole points', () => {
    expect(applyDeltas(START_SCORES, { cash: 2.6, morale: -2.4, reputation: 0 }, 1).deltas).toEqual({
      cash: 3,
      morale: -2,
      reputation: 0,
    });
  });

  it('loses when a score lands exactly on 10', () => {
    expect(applyDeltas(scores(30, 50, 50), { cash: -20, morale: 0, reputation: 0 }, 3).status).toBe('lost');
  });

  it('stays active at 11', () => {
    expect(applyDeltas(scores(31, 50, 50), { cash: -20, morale: 0, reputation: 0 }, 3).status).toBe('active');
  });

  it('wins when round 10 completes without a loss', () => {
    expect(applyDeltas(START_SCORES, { cash: 0, morale: 0, reputation: 0 }, 10).status).toBe('won');
    expect(applyDeltas(START_SCORES, { cash: 0, morale: 0, reputation: 0 }, 9).status).toBe('active');
  });

  it('loses when the 10th decision also drops a score to 10', () => {
    expect(applyDeltas(scores(50, 50, 25), { cash: 5, morale: 5, reputation: -15 }, 10).status).toBe('lost');
  });
});

describe('settleRound', () => {
  const crash = { cash: -20, morale: -20, reputation: -20 };

  it('never ends or scores an endless story', () => {
    expect(settleRound({ mode: 'endless', scores: null }, crash, 50)).toEqual({
      scores: null,
      deltas: null,
      status: 'active',
    });
  });

  it('leaves realistic scores alone when no deltas were requested', () => {
    expect(settleRound({ mode: 'realistic', scores: START_SCORES }, null, 0)).toEqual({
      scores: START_SCORES,
      deltas: null,
      status: 'active',
    });
  });

  it('applies realistic deltas', () => {
    expect(settleRound({ mode: 'realistic', scores: scores(25, 50, 50) }, crash, 2).status).toBe('lost');
  });
});
