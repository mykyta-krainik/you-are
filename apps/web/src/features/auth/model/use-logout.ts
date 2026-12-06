'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ROUTES } from '@/shared/config';
import { logout } from '../api/auth-api';
import { switchAccount } from './switch-account';

/** Ends the session and goes to the login page, whether or not the server answered. */
export function useLogout() {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function logOut() {
    setPending(true);
    try {
      await logout();
      switchAccount(null);
    } finally {
      router.replace(ROUTES.login);
    }
  }

  return { logOut, pending };
}
