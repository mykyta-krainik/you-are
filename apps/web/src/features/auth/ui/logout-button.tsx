'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ROUTES } from '@/shared/config';
import { logout } from '../api/auth-api';
import { switchAccount } from '../model/switch-account';

export function LogoutButton() {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function onClick() {
    setPending(true);
    try {
      await logout();
      switchAccount(null);
    } finally {
      router.replace(ROUTES.login);
    }
  }

  return (
    <button type="button" onClick={onClick} disabled={pending}>
      Log out
    </button>
  );
}
