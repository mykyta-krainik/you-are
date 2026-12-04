import { describe, expect, it } from 'vitest';
import { DAY_MS, MINUTE_MS, retryAfterSeconds, windowStart } from './rate-limits';

describe('fixed windows', () => {
  it('starts minute windows on the minute', () => {
    expect(windowStart(new Date('2026-03-01T10:15:59.999Z'), MINUTE_MS).toISOString()).toBe('2026-03-01T10:15:00.000Z');
    expect(windowStart(new Date('2026-03-01T10:16:00.000Z'), MINUTE_MS).toISOString()).toBe('2026-03-01T10:16:00.000Z');
  });

  it('starts day windows at UTC midnight', () => {
    expect(windowStart(new Date('2026-03-01T23:59:59.999Z'), DAY_MS).toISOString()).toBe('2026-03-01T00:00:00.000Z');
    expect(windowStart(new Date('2026-03-02T00:00:00.000Z'), DAY_MS).toISOString()).toBe('2026-03-02T00:00:00.000Z');
  });

  it('asks clients to retry when the window ends, never sooner than 1 second', () => {
    expect(retryAfterSeconds(new Date('2026-03-01T10:15:00.000Z'), MINUTE_MS)).toBe(60);
    expect(retryAfterSeconds(new Date('2026-03-01T10:15:30.200Z'), MINUTE_MS)).toBe(30);
    expect(retryAfterSeconds(new Date('2026-03-01T10:15:59.999Z'), MINUTE_MS)).toBe(1);
    expect(retryAfterSeconds(new Date('2026-03-01T23:00:00.000Z'), DAY_MS)).toBe(3600);
  });
});
