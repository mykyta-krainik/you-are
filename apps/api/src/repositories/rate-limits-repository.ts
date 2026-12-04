import { sql } from 'drizzle-orm';
import { windowStart, type WindowRule } from '../domain/rate-limits';
import type { Db } from './db';
import { rateLimits } from './schema';

export type ConsumeResult = { ok: true } | { ok: false; blocked: WindowRule };

export interface RateLimitsRepository {
  /** Counts one hit against every rule, all or nothing: if any rule is full, nothing is counted. */
  consume(rules: readonly WindowRule[], now: Date): Promise<ConsumeResult>;
}

class Blocked extends Error {
  constructor(readonly rule: WindowRule) {
    super('rate limit reached');
  }
}

export function createRateLimitsRepository(db: Db): RateLimitsRepository {
  return {
    async consume(rules, now) {
      try {
        await db.transaction(async (tx) => {
          for (const rule of rules) {
            // Atomic fixed-window upsert; a full window returns no row and is left unchanged.
            const [row] = await tx
              .insert(rateLimits)
              .values({ key: rule.key, windowStart: windowStart(now, rule.windowMs), count: 1 })
              .onConflictDoUpdate({
                target: [rateLimits.key, rateLimits.windowStart],
                set: { count: sql`${rateLimits.count} + 1` },
                setWhere: sql`${rateLimits.count} < ${rule.limit}`,
              })
              .returning({ count: rateLimits.count });
            if (!row) throw new Blocked(rule);
          }
        });
        return { ok: true };
      } catch (error) {
        if (error instanceof Blocked) return { ok: false, blocked: error.rule };
        throw error;
      }
    },
  };
}
