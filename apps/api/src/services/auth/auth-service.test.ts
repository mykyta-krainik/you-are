import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { UserIdSchema } from '@you-are/shared';
import { SESSION_TTL_MS } from '../../domain/session';
import type { SessionRecord, SessionsRepository } from '../../repositories/sessions-repository';
import type { UserRecord, UsersRepository } from '../../repositories/users-repository';
import { createAuthService } from './auth-service';

function setup() {
  const userRows = new Map<string, UserRecord>();
  const sessionRows = new Map<string, { userId: string; expiresAt: Date }>();
  const users: UsersRepository = {
    async findByEmail(email) {
      return userRows.get(email) ?? null;
    },
    async insert({ email, passwordHash }) {
      if (userRows.has(email)) return null;
      const row = { id: UserIdSchema.parse(randomUUID()), email, passwordHash };
      userRows.set(email, row);
      return row;
    },
  };
  const sessions: SessionsRepository = {
    async insert({ tokenHash, userId, expiresAt }) {
      sessionRows.set(tokenHash, { userId, expiresAt });
    },
    async findByTokenHash(tokenHash): Promise<SessionRecord | null> {
      const row = sessionRows.get(tokenHash);
      const user = [...userRows.values()].find((u) => u.id === row?.userId);
      return row && user ? { user: { id: user.id, email: user.email }, expiresAt: row.expiresAt } : null;
    },
    async delete(tokenHash) {
      sessionRows.delete(tokenHash);
    },
  };
  let now = new Date('2026-01-01T00:00:00Z');
  const auth = createAuthService({ users, sessions, now: () => now });
  return {
    auth,
    sessionRows,
    advance: (ms: number) => {
      now = new Date(now.getTime() + ms);
    },
  };
}

const credentials = { email: 'ada@example.com', password: 'long-enough-password' };

describe('auth service', () => {
  it('registers, authenticates the cookie token and stores only its hash', async () => {
    const { auth, sessionRows } = setup();
    const session = await auth.register(credentials);
    expect(session.user.email).toBe('ada@example.com');
    expect(sessionRows.has(session.token)).toBe(false);
    expect(sessionRows.size).toBe(1);
    expect(await auth.authenticate(session.token)).toEqual(session.user);
  });

  it('expires sessions after 7 days', async () => {
    const { auth, advance, sessionRows } = setup();
    const { token, expiresAt } = await auth.register(credentials);
    expect(expiresAt.toISOString()).toBe('2026-01-08T00:00:00.000Z');
    advance(SESSION_TTL_MS - 1);
    expect(await auth.authenticate(token)).not.toBeNull();
    advance(1);
    expect(await auth.authenticate(token)).toBeNull();
    expect(sessionRows.size).toBe(0);
  });

  it('gives the same error for a wrong password and an unknown email', async () => {
    const { auth } = setup();
    await auth.register(credentials);
    const wrongPassword = await auth.login({ ...credentials, password: 'not-the-password' }).catch((e) => e);
    const unknownEmail = await auth.login({ ...credentials, email: 'nobody@example.com' }).catch((e) => e);
    expect(wrongPassword).toMatchObject({ code: 'invalid_credentials' });
    expect(unknownEmail).toMatchObject({ code: 'invalid_credentials', message: wrongPassword.message });
  });

  it('logs in with the right password and logs out', async () => {
    const { auth } = setup();
    await auth.register(credentials);
    const { token } = await auth.login(credentials);
    await auth.logout(token);
    expect(await auth.authenticate(token)).toBeNull();
  });

  it('rejects a second account for the same email', async () => {
    const { auth } = setup();
    await auth.register(credentials);
    await expect(auth.register(credentials)).rejects.toMatchObject({ code: 'email_taken' });
  });
});
