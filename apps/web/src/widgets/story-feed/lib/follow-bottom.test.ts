import { describe, expect, it } from 'vitest';
import { scrolledUp } from './follow-bottom';

describe('scrolledUp', () => {
  it('is true when the reader moves up', () => {
    expect(scrolledUp({ top: 900, height: 2000 }, { top: 700, height: 2000 })).toBe(true);
  });

  it('is false when the page follows the text down, or does not move', () => {
    expect(scrolledUp({ top: 700, height: 2000 }, { top: 900, height: 2100 })).toBe(false);
    expect(scrolledUp({ top: 700, height: 2000 }, { top: 700, height: 2000 })).toBe(false);
  });

  it('is false when the page only got shorter and the browser clamped the position', () => {
    expect(scrolledUp({ top: 1200, height: 2000 }, { top: 1100, height: 1900 })).toBe(false);
  });
});
