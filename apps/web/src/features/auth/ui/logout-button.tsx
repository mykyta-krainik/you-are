'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ROUTES } from '@/shared/config';
import { Button } from '@/shared/ui';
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
    <Button variant="outline" onClick={onClick} disabled={pending}>
      Log out
    </Button>
  );
}
