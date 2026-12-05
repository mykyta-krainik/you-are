'use client';

import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useCurrentUser, type User } from '@/entities/user';
import { LogoutButton } from '@/features/auth';
import { logo } from '@/shared/brand';
import { ROUTES } from '@/shared/config';

/** The login and register pages always get the signed-out header, whatever the session says. */
const AUTH_ROUTES: readonly string[] = [ROUTES.login, ROUTES.register];

type View = { kind: 'signed-out' } | { kind: 'pending' } | { kind: 'signed-in'; user: User };

function useView(): View {
  const pathname = usePathname();
  const session = useCurrentUser();
  if (pathname !== null && AUTH_ROUTES.includes(pathname)) return { kind: 'signed-out' };
  switch (session.status) {
    case 'loading':
      return { kind: 'pending' };
    case 'authenticated':
      return { kind: 'signed-in', user: session.user };
    case 'anonymous':
    case 'error':
      return { kind: 'signed-out' };
  }
}

/** Rendered once by the root layout, so it stays mounted across navigation. */
export function Header() {
  const view = useView();

  return (
    <header className="header">
      <Link href={ROUTES.stories} className="wordmark">
        <Image src={logo} alt="" height={36} loading="eager" />
        You are
      </Link>
      {view.kind === 'signed-in' ? (
        <nav className="header-nav">
          <Link href={ROUTES.stories}>My stories</Link>
          <Link href={ROUTES.newStory}>New story</Link>
        </nav>
      ) : view.kind === 'pending' ? (
        // Holds the nav's place until the session is known, so nothing below it moves.
        <div className="header-nav" aria-hidden="true" />
      ) : null}
      <div className="header-end">
        {view.kind === 'signed-in' ? (
          <>
            <span className="header-email">{view.user.email}</span>
            <LogoutButton />
          </>
        ) : null}
      </div>
    </header>
  );
}
