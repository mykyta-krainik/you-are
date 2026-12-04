import type { FastifyReply, FastifyRequest } from 'fastify';
import { ERROR_STATUS, type ErrorBody } from '@you-are/shared';
import { z } from 'zod';
import { DomainError, RateLimitedError } from '../domain/errors';

/** The one place where any thrown value becomes a public `{code, message}`. */
export function toErrorBody(error: unknown): ErrorBody {
  if (error instanceof DomainError) return { code: error.code, message: error.message };
  if (error instanceof z.ZodError) return { code: 'invalid_input', message: z.prettifyError(error) };
  const statusCode = (error as { statusCode?: unknown }).statusCode;
  if (statusCode === 413) return { code: 'payload_too_large', message: 'Request body is too large' };
  if (typeof statusCode === 'number' && statusCode >= 400 && statusCode < 500) {
    return { code: 'invalid_input', message: (error as Error).message };
  }
  return { code: 'internal', message: 'Something went wrong' };
}

export function sendError(reply: FastifyReply, body: ErrorBody) {
  return reply.code(ERROR_STATUS[body.code]).send(body);
}

export function handleError(error: unknown, request: FastifyRequest, reply: FastifyReply) {
  const body = toErrorBody(error);
  if (body.code === 'internal') request.log.error({ err: error }, 'unhandled error');
  if (error instanceof RateLimitedError) reply.header('retry-after', String(error.retryAfterSeconds));
  return sendError(reply, body);
}
