import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { createSessionToken, hashSessionToken } from './session-token';

describe('session tokens', () => {
  it('creates a random 32-byte token and its SHA-256 hash', () => {
    const { token, tokenHash } = createSessionToken();
    expect(Buffer.from(token, 'base64url')).toHaveLength(32);
    expect(tokenHash).toBe(createHash('sha256').update(token).digest('hex'));
    expect(tokenHash).not.toContain(token);
  });

  it('never repeats a token', () => {
    const tokens = new Set(Array.from({ length: 100 }, () => createSessionToken().token));
    expect(tokens.size).toBe(100);
  });

  it('hashes deterministically so a cookie finds its session', () => {
    const { token, tokenHash } = createSessionToken();
    expect(hashSessionToken(token)).toBe(tokenHash);
  });
});
