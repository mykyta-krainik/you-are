'use client';

import type { ReactNode } from 'react';
import type { User } from '@/entities/user';
import { useRequiredUser } from '../model/use-required-user';

/** Renders `children` for the signed-in user; anonymous visitors go to the login page. */
export function SignedIn({ children }: { children: (user: User) => ReactNode }) {
  const session = useRequiredUser();

  switch (session.status) {
    case 'loading':
    case 'anonymous':
      return <main className="narrow">Loading…</main>;
    case 'error':
      return (
        <main className="narrow">
          <p className="error" role="alert">
            Could not load your session: {session.message}
          </p>
        </main>
      );
    case 'authenticated':
      return children(session.user);
  }
}
