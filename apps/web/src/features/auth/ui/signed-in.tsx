'use client';

import type { ReactNode } from 'react';
import { useRequiredUser } from '../model/use-required-user';

/** Renders `children` once the visitor is signed in; anonymous visitors go to the login page. */
export function SignedIn({ children }: { children: ReactNode }) {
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
      return children;
  }
}
