'use client';

import { useRequiredUser } from '@/features/auth';
import { Header } from '@/widgets/header';

export function StoriesPage() {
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
      return (
        <>
          <Header user={session.user} />
          <main>
            <h1>My stories</h1>
            <p>
              Signed in as <strong>{session.user.email}</strong>.
            </p>
            <p>No stories yet.</p>
          </main>
        </>
      );
  }
}
