import { describe, expect, it } from 'vitest';
import type { FeedTurn, TurnStream } from '@/entities/story';
import { roundEntries } from './rounds';

const turn = (round: number, decision: string | null): FeedTurn => ({ round, narrative: '…', decision, scoreDeltas: null });
const idle: TurnStream = { phase: 'idle' };

describe('roundEntries', () => {
  it('is empty while only the opening exists', () => {
    expect(roundEntries([turn(0, null)], idle)).toEqual([]);
    expect(roundEntries([], { phase: 'streaming', round: 0, text: '' })).toEqual([]);
  });

  it('lists every finished turn with its decision and marks the last as current', () => {
    expect(roundEntries([turn(0, 'Sign it'), turn(1, null)], idle)).toEqual([
      { round: 0, decision: 'Sign it', current: false },
      { round: 1, decision: null, current: true },
    ]);
  });

  it('adds the round being written, and makes it the current one', () => {
    expect(roundEntries([turn(0, 'Sign it')], { phase: 'streaming', round: 1, text: 'The…' })).toEqual([
      { round: 0, decision: 'Sign it', current: false },
      { round: 1, decision: null, current: true },
    ]);
  });

  it('does not list a streaming round twice', () => {
    const entries = roundEntries([turn(0, 'a'), turn(1, null)], { phase: 'streaming', round: 1, text: '' });
    expect(entries.map((entry) => entry.round)).toEqual([0, 1]);
  });
});
