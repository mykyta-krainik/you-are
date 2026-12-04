import { RateLimitedError } from '../domain/errors';
import { DAY_MS, rateLimitRules, retryAfterSeconds, type WindowRule } from '../domain/rate-limits';
import type { LlmProviderName } from '../integrations/llm/provider';
import type { RateLimitsRepository } from '../repositories/rate-limits-repository';

export type RateLimiterDeps = {
  repo: RateLimitsRepository;
  /** Daily request cap of each configured provider, for the whole app. */
  providerCaps: Partial<Record<LlmProviderName, number>>;
  now: () => Date;
};

/** Fixed-window limits of SPEC section 12, enforced in the API. Throws `RateLimitedError` (429). */
export function createRateLimiter({ repo, providerCaps, now }: RateLimiterDeps) {
  async function consume(rules: readonly WindowRule[]): Promise<void> {
    const at = now();
    const result = await repo.consume(rules, at);
    if (!result.ok) throw new RateLimitedError(retryAfterSeconds(at, result.blocked.windowMs));
  }

  return {
    auth: (ip: string) => consume(rateLimitRules.auth(ip)),
    login: (ip: string, email: string) => consume([...rateLimitRules.auth(ip), ...rateLimitRules.loginEmail(email)]),
    wikiSearch: (userId: string) => consume(rateLimitRules.wikiSearch(userId)),

    /**
     * Admits one provider request for a user: counts it against the user's limits and the first
     * candidate provider with room left today, all or nothing. A full provider moves on to the
     * next candidate; a full user limit, or no provider left, is a 429.
     */
    admitLlm(userId: string) {
      return async (candidates: readonly LlmProviderName[]): Promise<LlmProviderName> => {
        const userRules = rateLimitRules.llmUser(userId);
        const at = now();
        for (const provider of candidates) {
          const cap = providerCaps[provider];
          if (cap === undefined) continue;
          const result = await repo.consume([...userRules, rateLimitRules.llmProvider(provider, cap)], at);
          if (result.ok) return provider;
          if (userRules.includes(result.blocked)) {
            throw new RateLimitedError(retryAfterSeconds(at, result.blocked.windowMs));
          }
        }
        throw new RateLimitedError(
          retryAfterSeconds(at, DAY_MS),
          'The story generator has reached its daily limit, try again tomorrow',
        );
      };
    },
  };
}

export type RateLimiter = ReturnType<typeof createRateLimiter>;
