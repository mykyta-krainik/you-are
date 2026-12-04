'use client';

import type { User } from '@you-are/shared';
import { useEffect, useState } from 'react';
import { getCurrentUser } from '../api/get-current-user';

export type SessionState =
  | { status: 'loading' }
  | { status: 'anonymous' }
  | { status: 'authenticated'; user: User }
  | { status: 'error'; message: string };

export function useCurrentUser(): SessionState {
  const [state, setState] = useState<SessionState>({ status: 'loading' });

  useEffect(() => {
    let active = true;
    getCurrentUser().then(
      (user) => {
        if (active) setState(user ? { status: 'authenticated', user } : { status: 'anonymous' });
      },
      (error: unknown) => {
        if (active) setState({ status: 'error', message: error instanceof Error ? error.message : String(error) });
      },
    );
    return () => {
      active = false;
    };
  }, []);

  return state;
}
