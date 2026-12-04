import type { LoginRequest, RegisterRequest, User } from '@you-are/shared';
import { DomainError } from '../../domain/errors';
import { isSessionExpired, sessionExpiresAt } from '../../domain/session';
import type { SessionsRepository } from '../../repositories/sessions-repository';
import type { UserRecord, UsersRepository } from '../../repositories/users-repository';
import { hashPassword, verifyPassword } from './password';
import { createSessionToken, hashSessionToken } from './session-token';

export type Session = { user: User; token: string; expiresAt: Date };

export type AuthServiceDeps = {
  users: UsersRepository;
  sessions: SessionsRepository;
  now?: () => Date;
};

const toUser = ({ id, email }: UserRecord): User => ({ id, email });

export function createAuthService({ users, sessions, now = () => new Date() }: AuthServiceDeps) {
  // Unknown emails still pay for one scrypt run, so timing does not reveal which emails exist.
  let dummyHash: Promise<string> | undefined;
  const getDummyHash = () => (dummyHash ??= hashPassword('not-a-real-password'));

  async function startSession(user: User): Promise<Session> {
    const { token, tokenHash } = createSessionToken();
    const expiresAt = sessionExpiresAt(now());
    await sessions.insert({ tokenHash, userId: user.id, expiresAt });
    return { user, token, expiresAt };
  }

  return {
    async register({ email, password }: RegisterRequest): Promise<Session> {
      const created = await users.insert({ email, passwordHash: await hashPassword(password) });
      if (!created) throw new DomainError('email_taken', 'An account with this email already exists');
      return startSession(toUser(created));
    },

    async login({ email, password }: LoginRequest): Promise<Session> {
      const found = await users.findByEmail(email);
      const valid = await verifyPassword(password, found?.passwordHash ?? (await getDummyHash()));
      if (!found || !valid) throw new DomainError('invalid_credentials', 'Invalid email or password');
      return startSession(toUser(found));
    },

    async logout(token: string): Promise<void> {
      await sessions.delete(hashSessionToken(token));
    },

    /** The signed-in user for a cookie token, or null if the session is unknown or expired. */
    async authenticate(token: string): Promise<User | null> {
      const tokenHash = hashSessionToken(token);
      const session = await sessions.findByTokenHash(tokenHash);
      if (!session) return null;
      if (isSessionExpired(session.expiresAt, now())) {
        await sessions.delete(tokenHash);
        return null;
      }
      return session.user;
    },
  };
}

export type AuthService = ReturnType<typeof createAuthService>;
