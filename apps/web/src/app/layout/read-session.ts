import { AuthResponseSchema } from '@you-are/shared';
import { cookies } from 'next/headers';
import type { SessionState } from '@/entities/user';
import { apiOrigin } from '@/shared/config';

/** The API's answer to `/api/auth/me`, as the session the page starts with; anything unexpected is not an answer. */
export async function sessionFromResponse(response: Response): Promise<SessionState | null> {
  if (response.status === 401) return { status: 'anonymous' };
  if (!response.ok) return null;
  const parsed = AuthResponseSchema.safeParse(await response.json().catch(() => null));
  return parsed.success ? { status: 'authenticated', user: parsed.data.user } : null;
}

/**
 * Who is asking, decided while the page renders, so the first paint has the right header instead of a blank one that
 * fills in when the browser's own request returns. A slow or failing API gives `null` and the browser asks, as before.
 */
export async function readSession(): Promise<SessionState | null> {
  const cookie = (await cookies()).toString();
  if (!cookie) return { status: 'anonymous' };
  try {
    const response = await fetch(`${apiOrigin()}/api/auth/me`, {
      headers: { cookie },
      cache: 'no-store',
      signal: AbortSignal.timeout(1500),
    });
    return await sessionFromResponse(response);
  } catch {
    return null;
  }
}
