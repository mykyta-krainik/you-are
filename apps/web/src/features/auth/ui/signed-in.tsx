'use client';

import type { ReactNode } from 'react';
import { ErrorNotice, Page } from '@/shared/ui';
import { useRequiredUser } from '../model/use-required-user';

/** Renders `children` once the visitor is signed in; anonymous visitors go to the login page. */
export function SignedIn({ children }: { children: ReactNode }) {
  const session = useRequiredUser();

  switch (session.status) {
    case 'loading':
    case 'anonymous':
      // The header already holds the page's place; this wait is usually too short to show anything for.
      return (
        <Page narrow aria-busy="true">
          <span className="sr-only" role="status">
            Loading…
          </span>
        </Page>
      );
    case 'error':
      return (
        <Page narrow>
          <ErrorNotice error={{ message: `Could not load your session: ${session.message}` }} />
        </Page>
      );
    case 'authenticated':
      return children;
  }
}
