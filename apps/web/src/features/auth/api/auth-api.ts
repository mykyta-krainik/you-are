import { AuthResponseSchema, type LoginRequest, type RegisterRequest, type User } from '@you-are/shared';
import { apiPost, apiPostNoContent } from '@/shared/api';

export async function login(body: LoginRequest): Promise<User> {
  return (await apiPost('/api/auth/login', body, AuthResponseSchema)).user;
}

export async function register(body: RegisterRequest): Promise<User> {
  return (await apiPost('/api/auth/register', body, AuthResponseSchema)).user;
}

export function logout(): Promise<void> {
  return apiPostNoContent('/api/auth/logout');
}
