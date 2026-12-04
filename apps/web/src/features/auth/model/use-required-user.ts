'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { useCurrentUser, type SessionState } from '@/entities/user';
import { ROUTES } from '@/shared/config';

/** Current session for pages that need one; sends anonymous visitors to the login page. */
export function useRequiredUser(): SessionState {
  const session = useCurrentUser();
  const router = useRouter();

  useEffect(() => {
    if (session.status === 'anonymous') router.replace(ROUTES.login);
  }, [session.status, router]);

  return session;
}
