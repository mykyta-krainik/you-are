import { eq } from 'drizzle-orm';
import type { UserId } from '@you-are/shared';
import type { Db } from './db';
import { users } from './schema';

export type UserRecord = { id: UserId; email: string; passwordHash: string };

export interface UsersRepository {
  findByEmail(email: string): Promise<UserRecord | null>;
  /** Returns null when the email is already taken. */
  insert(input: { email: string; passwordHash: string }): Promise<UserRecord | null>;
}

const columns = { id: users.id, email: users.email, passwordHash: users.passwordHash };

export function createUsersRepository(db: Db): UsersRepository {
  return {
    async findByEmail(email) {
      const [row] = await db.select(columns).from(users).where(eq(users.email, email));
      return row ?? null;
    },
    async insert(input) {
      const [row] = await db
        .insert(users)
        .values(input)
        .onConflictDoNothing({ target: users.email })
        .returning(columns);
      return row ?? null;
    },
  };
}
