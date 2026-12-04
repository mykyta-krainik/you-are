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
