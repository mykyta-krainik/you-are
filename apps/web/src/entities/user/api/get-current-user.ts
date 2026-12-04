import { AuthResponseSchema, type User } from '@you-are/shared';
import { ApiError, apiGet } from '@/shared/api';

/** The signed-in user, or null when there is no valid session. */
export async function getCurrentUser(): Promise<User | null> {
  try {
    const { user } = await apiGet('/api/auth/me', AuthResponseSchema);
    return user;
  } catch (error) {
    if (error instanceof ApiError && error.code === 'unauthorized') return null;
    throw error;
  }
}
