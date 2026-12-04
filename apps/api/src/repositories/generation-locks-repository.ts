import { and, eq, isNull, lte, or } from 'drizzle-orm';
import type { UserId } from '@you-are/shared';
import type { GenerationLease } from '../domain/story';
import type { Db } from './db';
import { users } from './schema';

/** One generation per user at a time, held in `users.generating_until` (SPEC section 8). */
export interface GenerationLocksRepository {
  /** Takes the lock only if it is free or expired; null when another generation holds it. */
  acquire(userId: UserId, until: Date, now: Date): Promise<GenerationLease | null>;
  /** Frees the lock only if this lease still holds it. */
  release(lease: GenerationLease): Promise<void>;
}

export function createGenerationLocksRepository(db: Db): GenerationLocksRepository {
  return {
    async acquire(userId, until, now) {
      const [row] = await db
        .update(users)
        .set({ generatingUntil: until })
        .where(and(eq(users.id, userId), or(isNull(users.generatingUntil), lte(users.generatingUntil, now))))
        .returning({ id: users.id });
      return row ? { userId, until } : null;
    },
    async release(lease) {
      await db
        .update(users)
        .set({ generatingUntil: null })
        .where(and(eq(users.id, lease.userId), eq(users.generatingUntil, lease.until)));
    },
  };
}
