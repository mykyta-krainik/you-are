import type { FastifyPluginAsync, FastifyReply } from 'fastify';
import { LoginRequestSchema, RegisterRequestSchema, type AuthResponse } from '@you-are/shared';
import type { AuthService, Session } from '../services/auth/auth-service';
import { SESSION_COOKIE, sessionOf } from './guards';

export function authRoutes({ auth, cookieSecure }: { auth: AuthService; cookieSecure: boolean }) {
  const cookieOptions = { httpOnly: true, secure: cookieSecure, sameSite: 'lax', path: '/' } as const;

  const sendSession = (reply: FastifyReply, session: Session) =>
    reply
      .setCookie(SESSION_COOKIE, session.token, { ...cookieOptions, expires: session.expiresAt })
      .send({ user: session.user } satisfies AuthResponse);

  const publicRoutes: FastifyPluginAsync = async (app) => {
    app.post('/api/auth/register', async (request, reply) =>
      sendSession(reply, await auth.register(RegisterRequestSchema.parse(request.body))),
    );
    app.post('/api/auth/login', async (request, reply) =>
      sendSession(reply, await auth.login(LoginRequestSchema.parse(request.body))),
    );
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
