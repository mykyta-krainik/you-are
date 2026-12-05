import { describe, expect, it } from 'vitest';
import { endResult } from './end-result';

describe('endResult', () => {
  it('says the player won', () => {
    expect(endResult(true, { cash: 55, morale: 58, reputation: 54 }, 10)).toBe(
      'You kept the company standing through all 10 decisions.',
    );
  });

  it('names the score that fell and the decision where it happened', () => {
    expect(endResult(false, { cash: 10, morale: 30, reputation: 60 }, 2)).toBe(
      'You lost at decision 2, when cash fell to 10.',
    );
  });

  it('names every score that fell', () => {
    expect(endResult(false, { cash: 4, morale: 9, reputation: 0 }, 7)).toBe(
      'You lost at decision 7, when cash fell to 4, morale to 9, and reputation to 0.',
    );
  });
});
