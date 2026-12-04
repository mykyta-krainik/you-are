import type { FastifyPluginAsync, FastifyReply, FastifyRequest } from 'fastify';
import { LoginRequestSchema, RegisterRequestSchema, type AuthResponse } from '@you-are/shared';
import type { AuthService, Session } from '../services/auth/auth-service';
import type { RateLimiter } from '../services/rate-limiter';
import { SESSION_COOKIE, sessionOf } from './guards';

export type AuthRoutesDeps = {
  auth: AuthService;
  limiter: RateLimiter;
  cookieSecure: boolean;
  clientIp: (request: FastifyRequest) => string;
};

export function authRoutes({ auth, limiter, cookieSecure, clientIp }: AuthRoutesDeps) {
  const cookieOptions = { httpOnly: true, secure: cookieSecure, sameSite: 'lax', path: '/' } as const;

  const sendSession = (reply: FastifyReply, session: Session) =>
    reply
      .setCookie(SESSION_COOKIE, session.token, { ...cookieOptions, expires: session.expiresAt })
      .send({ user: session.user } satisfies AuthResponse);

  const publicRoutes: FastifyPluginAsync = async (app) => {
    app.post('/api/auth/register', async (request, reply) => {
      await limiter.auth(clientIp(request));
      return sendSession(reply, await auth.register(RegisterRequestSchema.parse(request.body)));
    });
    app.post('/api/auth/login', async (request, reply) => {
      const credentials = LoginRequestSchema.parse(request.body);
      await limiter.login(clientIp(request), credentials.email);
      return sendSession(reply, await auth.login(credentials));
    });
  };

  const sessionRoutes: FastifyPluginAsync = async (app) => {
    app.post('/api/auth/logout', async (request, reply) => {
      await auth.logout(sessionOf(request).token);
      return reply.clearCookie(SESSION_COOKIE, cookieOptions).code(204).send();
    });
    app.get('/api/auth/me', async (request) => ({ user: sessionOf(request).user }) satisfies AuthResponse);
  };

  return { publicRoutes, sessionRoutes };
}
