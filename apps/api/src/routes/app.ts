import fastifyCookie from '@fastify/cookie';
import Fastify, { type FastifyInstance } from 'fastify';
import { LIMITS } from '@you-are/shared';
import type { AuthService } from '../services/auth/auth-service';
import type { LeadersService } from '../services/leaders/leaders-service';
import type { Logger } from '../services/logger';
import type { RateLimiter } from '../services/rate-limiter';
import type { StoriesService } from '../services/stories/stories-service';
import { authRoutes } from './auth-routes';
import { clientIpResolver } from './client-ip';
import { handleError, sendError } from './errors';
import { requireSameOriginJson, requireSession } from './guards';
import { healthRoutes } from './health-routes';
import { leadersRoutes } from './leaders-routes';
import { storiesRoutes } from './stories-routes';

export type Services = {
  auth: AuthService;
  limiter: RateLimiter;
  leaders: LeadersService;
  stories: StoriesService;
};

export type HttpDeps = {
  appOrigin: string;
  cookieSecure: boolean;
  clientIpHeader: string | null;
  logLevel: string;
  /** Builds the services once the app's logger exists. */
  services: (log: Logger) => Services;
};

export function createHttpApp({ appOrigin, cookieSecure, clientIpHeader, logLevel, services }: HttpDeps): FastifyInstance {
  const app = Fastify({ logger: { level: logLevel }, bodyLimit: LIMITS.bodyBytes });
  const { auth, limiter, leaders, stories } = services(app.log);
  const clientIp = clientIpResolver(clientIpHeader);

  app.register(fastifyCookie);
  app.decorateRequest('session', null);
  app.setErrorHandler(handleError);
  app.setNotFoundHandler((_request, reply) => sendError(reply, { code: 'not_found', message: 'Not found' }));
  app.addHook('onRequest', requireSameOriginJson(appOrigin));

  const { publicRoutes, sessionRoutes } = authRoutes({ auth, limiter, cookieSecure, clientIp });
  app.register(publicRoutes);
  app.register(async (signedIn) => {
    signedIn.addHook('preHandler', requireSession(auth));
    signedIn.register(sessionRoutes);
    signedIn.register(leadersRoutes({ leaders, limiter }));
    signedIn.register(storiesRoutes({ stories }));
    signedIn.register(healthRoutes(clientIp));
  });

  return app;
}
