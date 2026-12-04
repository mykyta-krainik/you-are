import type { ErrorCode } from '@you-are/shared';

/** An expected failure with a public code; routes turn it into `{code, message}`. */
export class DomainError extends Error {
  constructor(
    readonly code: ErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'DomainError';
  }
}

/** 429 with the seconds until the blocking window ends, sent as `Retry-After`. */
export class RateLimitedError extends DomainError {
  constructor(
    readonly retryAfterSeconds: number,
    message = 'Too many requests, try again later',
  ) {
    super('rate_limited', message);
    this.name = 'RateLimitedError';
  }
}
