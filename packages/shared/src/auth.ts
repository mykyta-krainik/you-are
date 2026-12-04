import { z } from 'zod';
import { LIMITS } from './constants';
import { UserIdSchema } from './primitives';

export const EmailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email().max(LIMITS.emailMaxChars));

export const PasswordSchema = z
  .string()
  .min(LIMITS.passwordMinChars)
  .max(LIMITS.passwordMaxChars);

/** POST /api/auth/register */
export const RegisterRequestSchema = z.object({
  email: EmailSchema,
  password: PasswordSchema,
});
export type RegisterRequest = z.infer<typeof RegisterRequestSchema>;

/** POST /api/auth/login. Length rules are not enforced here, so a bad password reads as bad credentials. */
export const LoginRequestSchema = z.object({
  email: EmailSchema,
  password: z.string().min(1).max(LIMITS.passwordMaxChars),
});
export type LoginRequest = z.infer<typeof LoginRequestSchema>;

export const UserSchema = z.object({
  id: UserIdSchema,
  email: z.string(),
});
export type User = z.infer<typeof UserSchema>;

/** Response of register, login and GET /api/auth/me. Logout returns 204 with no body. */
export const AuthResponseSchema = z.object({ user: UserSchema });
export type AuthResponse = z.infer<typeof AuthResponseSchema>;
