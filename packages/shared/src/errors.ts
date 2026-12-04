import { z } from 'zod';

/** Every error code the API returns, with its HTTP status. */
export const ERROR_STATUS = {
  invalid_input: 400,
  unauthorized: 401,
  invalid_credentials: 401,
  forbidden_origin: 403,
  not_found: 404,
  email_taken: 409,
  wrong_round: 409,
  generation_in_progress: 409,
  payload_too_large: 413,
  not_a_business_leader: 422,
  rate_limited: 429,
  internal: 500,
  upstream_failed: 502,
} as const;

export type ErrorCode = keyof typeof ERROR_STATUS;

export const ErrorCodeSchema = z.enum(
  Object.keys(ERROR_STATUS) as [ErrorCode, ...ErrorCode[]],
);

export const ErrorBodySchema = z.object({
  code: ErrorCodeSchema,
  message: z.string(),
});
export type ErrorBody = z.infer<typeof ErrorBodySchema>;
