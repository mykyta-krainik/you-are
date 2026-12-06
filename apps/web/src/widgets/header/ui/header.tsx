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

// At 640px and below the header is a grid: the logo and the theme on the first row, the nav and Log out on the second
// (the `narrow` variant). At 719px and below the email goes (`squeezed`). Both are defined in globals.css.
const NAV = 'flex min-h-11 shrink-0 gap-5 narrow:[grid-area:nav]';

/** The login and register pages get the signed-out header and never ask for the session. */
const AUTH_ROUTES: readonly string[] = [ROUTES.login, ROUTES.register];

function HeaderEnd({ children }: { children?: ReactNode }) {
  return (
    <div className="ml-auto flex min-w-0 items-center gap-4 narrow:contents narrow:*:justify-self-end">
      {children}
      <ThemeToggle className="narrow:[grid-area:theme]" />
    </div>
  );
}

function NavLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className="inline-flex min-h-11 items-center whitespace-nowrap text-muted-foreground no-underline hover:text-foreground"
    >
      {children}
    </Link>
  );
}

function SessionParts() {
  const session = useCurrentUser();

  switch (session.status) {
    case 'loading':
      return (
        <>
          {/* Holds the nav's place until the session is known, so nothing below it moves. */}
          <div className={NAV} aria-hidden="true" />
          <HeaderEnd />
        </>
      );
    case 'authenticated':
      return (
        <>
          <nav className={NAV}>
            <NavLink href={ROUTES.stories}>My stories</NavLink>
            <NavLink href={ROUTES.newStory}>New story</NavLink>
          </nav>
          <HeaderEnd>
            {/* The one header item that gives way: it truncates before anything wraps. */}
            <span className="max-w-64 truncate text-[0.9rem] text-muted-foreground squeezed:hidden">
              {session.user.email}
            </span>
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
    <header className="flex items-center gap-x-7 border-b border-border py-1 px-[max(var(--gutter),calc((100%_-_var(--page-width))/2_+_var(--gutter)))] narrow:grid narrow:grid-cols-[1fr_auto] narrow:[grid-template-areas:'brand_theme'_'nav_end']">
      {/* The masks and "You are": the decisions that go well and the ones that go badly. */}
      <Link
        href={ROUTES.stories}
        className="inline-flex min-h-11 shrink-0 items-center gap-2 font-serif text-[1.375rem] leading-normal font-semibold whitespace-nowrap no-underline [font-variation-settings:'opsz'_72] narrow:[grid-area:brand]"
      >
        <Image src={logo} alt="" height={36} loading="eager" className="block" />
        You are
      </Link>
      {onAuthPage ? <HeaderEnd /> : <SessionParts />}
    </header>
  );
}
