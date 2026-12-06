import type { UserId } from '@you-are/shared';
import type { Env, LlmTarget } from './env';
import { withFallback } from './integrations/llm/fallback';
import { createProvider } from './integrations/llm/registry';
import { createWikidataClient } from './integrations/wikipedia/wikidata-client';
import { createWikipediaClient } from './integrations/wikipedia/wikipedia-client';
import { createDb } from './repositories/db';
import { createGenerationLocksRepository } from './repositories/generation-locks-repository';
import { createRateLimitsRepository } from './repositories/rate-limits-repository';
import { createSessionsRepository } from './repositories/sessions-repository';
import { createStoriesRepository } from './repositories/stories-repository';
import { createUsersRepository } from './repositories/users-repository';
import { createWikiRepository } from './repositories/wiki-repository';
import { createHttpApp } from './routes/app';
import { createArticleStore } from './services/articles';
import { createAuthService } from './services/auth/auth-service';
import { createLeadersService } from './services/leaders/leaders-service';
import { createRateLimiter } from './services/rate-limiter';
import { createStoriesService } from './services/stories/stories-service';

/** Test seams: no outbound network and a controllable clock. */
export type ServerOverrides = { fetch?: typeof fetch; now?: () => Date };

/** Wires repositories and integrations into services, and services into routes. */
export function buildServer(env: Env, { fetch = globalThis.fetch, now = () => new Date() }: ServerOverrides = {}) {
  const { db, close } = createDb(env.databaseUrl);
  const wikiRepo = createWikiRepository(db);
  const wiki = createWikipediaClient({
    userAgent: env.wikiUserAgent,
    fetch,
    baseUrlOverride: env.wikiBaseUrlOverride,
  });
  const wikidata = createWikidataClient({
    userAgent: env.wikiUserAgent,
    fetch,
    baseUrlOverride: env.wikiBaseUrlOverride,
  });
  const articles = createArticleStore({ wiki, repo: wikiRepo, now });

  const targets = [env.llm.primary, env.llm.fallback].filter((target): target is LlmTarget => target !== null);
  const providers = targets.map(createProvider);
  const limiter = createRateLimiter({
    repo: createRateLimitsRepository(db),
    providerCaps: Object.fromEntries(targets.map((target) => [target.provider, target.dailyCap])),
    now,
  });

  const app = createHttpApp({
    appOrigin: env.appOrigin,
    cookieSecure: env.cookieSecure,
    clientIpHeader: env.clientIpHeader,
    logLevel: env.logLevel,
    services: (log) => {
      const llmFor = (userId: UserId) =>
        withFallback(providers, limiter.admitLlm(userId), (provider, error) =>
          log.warn({ provider, err: error }, 'llm provider request failed'),
        );
      return {
        auth: createAuthService({ users: createUsersRepository(db), sessions: createSessionsRepository(db), now }),
        limiter,
        leaders: createLeadersService({ wiki, wikidata, articles, repo: wikiRepo, llmFor }),
        stories: createStoriesService({
          repo: createStoriesRepository(db),
          locks: createGenerationLocksRepository(db),
          wikiRepo,
          articles,
          llmFor,
          now,
          log,
        }),
      };
    },
  });
  app.addHook('onClose', close);
  return app;
}
