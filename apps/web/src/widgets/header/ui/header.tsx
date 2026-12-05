'use client';

import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { useCurrentUser } from '@/entities/user';
import { LogoutButton } from '@/features/auth';
import { logo } from '@/shared/brand';
import { ROUTES } from '@/shared/config';
import { ThemeToggle } from '@/shared/ui';

/** The login and register pages get the signed-out header and never ask for the session. */
const AUTH_ROUTES: readonly string[] = [ROUTES.login, ROUTES.register];

function HeaderEnd({ children }: { children?: ReactNode }) {
  return (
    <div className="header-end">
      {children}
      <ThemeToggle />
    </div>
  );
}

function SessionParts() {
  const session = useCurrentUser();

  switch (session.status) {
    case 'loading':
      return (
        <>
          {/* Holds the nav's place until the session is known, so nothing below it moves. */}
          <div className="header-nav" aria-hidden="true" />
          <HeaderEnd />
        </>
      );
    case 'authenticated':
      return (
        <>
          <nav className="header-nav">
            <Link href={ROUTES.stories}>My stories</Link>
            <Link href={ROUTES.newStory}>New story</Link>
          </nav>
          <HeaderEnd>
            <span className="header-email">{session.user.email}</span>
            <LogoutButton />
          </HeaderEnd>
        </>
      );
    case 'anonymous':
    case 'error':
      return <HeaderEnd />;
  }
}

/** Rendered once by the root layout, so it stays mounted across navigation. */
export function Header() {
  const pathname = usePathname();
  const onAuthPage = pathname !== null && AUTH_ROUTES.includes(pathname);

  return (
    <header className="header">
      <Link href={ROUTES.stories} className="wordmark">
        <Image src={logo} alt="" height={36} loading="eager" />
        You are
      </Link>
      {onAuthPage ? <HeaderEnd /> : <SessionParts />}
    </header>
  );
}
