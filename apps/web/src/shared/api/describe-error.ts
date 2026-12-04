import type { ErrorCode } from '@you-are/shared';
import { ApiError } from './client';

/** What the UI shows for a failed request. */
export type ErrorInfo = {
  code: ErrorCode | 'network';
  message: string;
  /** When trying again makes sense (epoch ms), from `Retry-After`; null when the server sent none. */
  retryAt: number | null;
};

const MESSAGES: Partial<Record<ErrorCode, string>> = {
  unauthorized: 'Your session has ended. Log in again.',
  not_found: 'This story does not exist or belongs to another account.',
  wrong_round: 'This story has moved on, maybe in another tab. Reload the page.',
  generation_in_progress: 'A turn is still being written. Wait a moment and try again.',
  not_a_business_leader: 'This person does not look like a business leader. Try someone else.',
  rate_limited: 'Too many requests.',
  upstream_failed: 'Wikipedia or the AI provider did not answer. Try again.',
  internal: 'Something went wrong on our side. Try again.',
};

export function messageFor(code: ErrorCode, fallback: string): string {
  return MESSAGES[code] ?? fallback;
}

export function describeError(error: unknown, now = Date.now()): ErrorInfo {
  if (error instanceof ApiError) {
    return {
      code: error.code,
      message: messageFor(error.code, error.message),
      retryAt: error.retryAfterSeconds === null ? null : now + error.retryAfterSeconds * 1000,
    };
  }
  return { code: 'network', message: 'Could not reach the server. Check your connection and try again.', retryAt: null };
}
