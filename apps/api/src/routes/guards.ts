import type { FastifyRequest } from 'fastify';
import type { User } from '@you-are/shared';
import { DomainError } from '../domain/errors';
import type { AuthService } from '../services/auth/auth-service';

export const SESSION_COOKIE = 'sid';

declare module 'fastify' {
  interface FastifyRequest {
    session: { user: User; token: string } | null;
  }
}

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
const JSON_CONTENT_TYPE = /^application\/json\s*(;|$)/i;

/** CSRF guard: state-changing requests must be JSON and come from the web app's origin. */
export function requireSameOriginJson(appOrigin: string) {
  return async (request: FastifyRequest) => {
    if (SAFE_METHODS.has(request.method)) return;
    if (request.headers.origin !== appOrigin) {
      throw new DomainError('forbidden_origin', 'Request origin is not allowed');
    }
    if (!JSON_CONTENT_TYPE.test(request.headers['content-type'] ?? '')) {
      throw new DomainError('invalid_input', 'Content-Type must be application/json');
    }
  };
}

export function requireSession(auth: AuthService) {
  return async (request: FastifyRequest) => {
    const token = request.cookies[SESSION_COOKIE];
    const user = token ? await auth.authenticate(token) : null;
    if (!token || !user) throw new DomainError('unauthorized', 'Sign in to continue');
    request.session = { user, token };
  };
}

/** The session set by `requireSession`; only call it from routes registered behind that guard. */
export function sessionOf(request: FastifyRequest): { user: User; token: string } {
  if (!request.session) throw new DomainError('unauthorized', 'Sign in to continue');
  return request.session;
}
