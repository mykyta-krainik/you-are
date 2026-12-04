import fastifyCookie from '@fastify/cookie';
import Fastify, { type FastifyInstance } from 'fastify';
import { LIMITS } from '@you-are/shared';
import type { AuthService } from '../services/auth/auth-service';
import { authRoutes } from './auth-routes';
import { handleError, sendError } from './errors';
import { requireSameOriginJson, requireSession } from './guards';
import { healthRoutes } from './health-routes';

export type HttpDeps = { auth: AuthService; appOrigin: string; cookieSecure: boolean };

export function createHttpApp({ auth, appOrigin, cookieSecure }: HttpDeps): FastifyInstance {
  const app = Fastify({ logger: true, bodyLimit: LIMITS.bodyBytes });

  app.register(fastifyCookie);
  app.decorateRequest('session', null);
  app.setErrorHandler(handleError);
  app.setNotFoundHandler((_request, reply) => sendError(reply, { code: 'not_found', message: 'Not found' }));
  app.addHook('onRequest', requireSameOriginJson(appOrigin));

  const { publicRoutes, sessionRoutes } = authRoutes({ auth, cookieSecure });
  app.register(publicRoutes);
  app.register(async (signedIn) => {
    signedIn.addHook('preHandler', requireSession(auth));
    signedIn.register(sessionRoutes);
    signedIn.register(healthRoutes);
  });

  return app;
}
