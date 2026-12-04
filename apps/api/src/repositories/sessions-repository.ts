import { eq } from 'drizzle-orm';
import type { User, UserId } from '@you-are/shared';
import type { Db } from './db';
import { authSessions, users } from './schema';

export type SessionRecord = { user: User; expiresAt: Date };

export interface SessionsRepository {
  insert(session: { tokenHash: string; userId: UserId; expiresAt: Date }): Promise<void>;
  findByTokenHash(tokenHash: string): Promise<SessionRecord | null>;
  delete(tokenHash: string): Promise<void>;
}

export function createSessionsRepository(db: Db): SessionsRepository {
  return {
    async insert(session) {
      await db.insert(authSessions).values(session);
    },
    async findByTokenHash(tokenHash) {
      const [row] = await db
        .select({ id: users.id, email: users.email, expiresAt: authSessions.expiresAt })
        .from(authSessions)
        .innerJoin(users, eq(users.id, authSessions.userId))
        .where(eq(authSessions.tokenHash, tokenHash));
      return row ? { user: { id: row.id, email: row.email }, expiresAt: row.expiresAt } : null;
    },
    async delete(tokenHash) {
      await db.delete(authSessions).where(eq(authSessions.tokenHash, tokenHash));
    },
  };
}
