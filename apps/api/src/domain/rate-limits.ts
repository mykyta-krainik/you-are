/** One fixed-window counter: at most `limit` hits per `windowMs`, counted under `key`. */
export type WindowRule = { key: string; limit: number; windowMs: number };

export const MINUTE_MS = 60_000;
export const HOUR_MS = 60 * MINUTE_MS;
export const DAY_MS = 24 * HOUR_MS;

/** SPEC section 12. Provider caps come from env (`LLM_DAILY_CAP`, `LLM_FALLBACK_DAILY_CAP`). */
export const RATE_LIMITS = {
  authPerIp: { limit: 5, windowMs: MINUTE_MS },
  loginPerEmail: { limit: 10, windowMs: HOUR_MS },
  wikiSearchPerUser: { limit: 20, windowMs: MINUTE_MS },
  llmPerUserMinute: { limit: 5, windowMs: MINUTE_MS },
  llmPerUserDay: { limit: 20, windowMs: DAY_MS },
} as const;

/** Every key the API counts. Register and login share the per-IP budget. */
export const rateLimitRules = {
  auth: (ip: string): WindowRule[] => [{ key: `auth:ip:${ip}`, ...RATE_LIMITS.authPerIp }],
  loginEmail: (email: string): WindowRule[] => [{ key: `login:email:${email}`, ...RATE_LIMITS.loginPerEmail }],
  wikiSearch: (userId: string): WindowRule[] => [{ key: `wiki:user:${userId}`, ...RATE_LIMITS.wikiSearchPerUser }],
  llmUser: (userId: string): WindowRule[] => [
    { key: `llm:user:${userId}:minute`, ...RATE_LIMITS.llmPerUserMinute },
    { key: `llm:user:${userId}:day`, ...RATE_LIMITS.llmPerUserDay },
  ],
  llmProvider: (provider: string, dailyCap: number): WindowRule => ({
    key: `llm:provider:${provider}:day`,
    limit: dailyCap,
    windowMs: DAY_MS,
  }),
};

/** Windows are aligned to the Unix epoch, so day windows start at UTC midnight. */
export function windowStart(now: Date, windowMs: number): Date {
  return new Date(Math.floor(now.getTime() / windowMs) * windowMs);
}

/** Whole seconds until the window that contains `now` ends; at least 1. */
export function retryAfterSeconds(now: Date, windowMs: number): number {
  const end = windowStart(now, windowMs).getTime() + windowMs;
  return Math.max(1, Math.ceil((end - now.getTime()) / 1000));
}
