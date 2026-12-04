import { createHash, randomBytes } from 'node:crypto';

/** The raw token goes only into the cookie; the database stores its SHA-256 hash. */
export function createSessionToken(): { token: string; tokenHash: string } {
  const token = randomBytes(32).toString('base64url');
  return { token, tokenHash: hashSessionToken(token) };
}

export function hashSessionToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}
