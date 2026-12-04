import { ErrorBodySchema, type ErrorCode, type StreamEvent } from '@you-are/shared';
import type { z } from 'zod';
import { readSse } from './sse';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: ErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

type Method = 'GET' | 'POST';

async function toApiError(response: Response): Promise<ApiError> {
  const body: unknown = await response.json().catch(() => null);
  const parsed = ErrorBodySchema.safeParse(body);
  return parsed.success
    ? new ApiError(response.status, parsed.data.code, parsed.data.message)
    : new ApiError(response.status, 'internal', `Request failed with HTTP ${response.status}`);
}

/** State-changing requests always carry a JSON body, because the API rejects any other content type. */
async function send(path: string, method: Method, body: unknown): Promise<Response> {
  const init: RequestInit =
    method === 'GET'
      ? { method, credentials: 'same-origin' }
      : {
          method,
          credentials: 'same-origin',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(body ?? {}),
        };
  const response = await fetch(path, init);
  if (!response.ok) throw await toApiError(response);
  return response;
}

export async function apiGet<T>(path: string, schema: z.ZodType<T>): Promise<T> {
  const response = await send(path, 'GET', undefined);
  return schema.parse(await response.json());
}

export async function apiPost<T>(path: string, body: unknown, schema: z.ZodType<T>): Promise<T> {
  const response = await send(path, 'POST', body);
  return schema.parse(await response.json());
}

/** For endpoints that answer 204 No Content. */
export async function apiPostNoContent(path: string, body: unknown = {}): Promise<void> {
  await send(path, 'POST', body);
}

/** Opens an SSE stream over fetch. Errors before the stream starts throw `ApiError`. */
export async function apiStream(
  path: string,
  request: { method: 'GET' } | { method: 'POST'; body: unknown } = { method: 'GET' },
): Promise<AsyncGenerator<StreamEvent>> {
  const response = await send(path, request.method, 'body' in request ? request.body : undefined);
  if (!response.body) throw new ApiError(response.status, 'internal', 'Stream response has no body');
  return readSse(response.body);
}
