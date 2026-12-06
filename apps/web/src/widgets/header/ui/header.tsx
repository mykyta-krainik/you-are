'use client';

import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState, type ComponentType, type ReactNode } from 'react';
import { useCurrentUser } from '@/entities/user';
import { logo } from '@/shared/brand';
import { ROUTES } from '@/shared/config';
import { ThemeToggle } from '@/shared/ui';
import { navState } from '../lib/active-nav';
import { AvatarPlaceholder } from './avatar';

/**
 * Base UI's Menu is the heaviest part of the header and a closed menu needs none of it, so it loads on its own after
 * the page is up. The avatar is the inert look-alike until then, on the server, in hydration and after, so the one
 * swap to the real button changes nothing the eye can see (a Suspense boundary here swapped twice around hydration).
 */
function Account({ email }: { email: string }) {
  const [Menu, setMenu] = useState<ComponentType<{ email: string }> | null>(null);
  useEffect(() => {
    let current = true;
    void import('./user-menu').then((module) => {
      if (current) setMenu(() => module.UserMenu);
    });
    return () => {
      current = false;
    };
  }, []);
  return Menu ? <Menu email={email} /> : <AvatarPlaceholder email={email} />;
}

/** The login and register pages get the signed-out header and never ask for the session. */
const AUTH_ROUTES: readonly string[] = [ROUTES.login, ROUTES.register];

// At 640px and below the header is a grid: the logo and the account on the first row, the nav on the second
// (the `narrow` variant, defined in globals.css).
const NAV = 'flex min-h-11 shrink-0 gap-5 narrow:[grid-area:nav]';

function HeaderEnd({ children }: { children: ReactNode }) {
  return <div className="ml-auto flex items-center gap-4 narrow:[grid-area:end]">{children}</div>;
}

/** The current page is ink with a bar on the header's own rule; the others are quiet. Brass stays with the player. */
function NavLink({ href, pathname, children }: { href: string; pathname: string | null; children: ReactNode }) {
  const state = navState(href, pathname);
  return (
    <Link
      href={href}
      {...(state ? { 'aria-current': state === 'page' ? ('page' as const) : ('true' as const) } : {})}
      className={`relative inline-flex min-h-11 items-center whitespace-nowrap no-underline hover:text-foreground ${
        state ? 'text-foreground after:absolute after:inset-x-0 after:-bottom-[5px] after:h-0.5 after:bg-foreground' : 'text-muted-foreground'
      }`}
    >
      {children}
    </Link>
  );
}

function SessionParts({ pathname }: { pathname: string | null }) {
  const session = useCurrentUser();

  switch (session.status) {
    case 'loading':
      return (
        <>
          {/* Hold the nav's and the avatar's places until the session is known, so nothing moves. */}
          <div className={NAV} aria-hidden="true" />
          <HeaderEnd>
            <span className="size-11" aria-hidden="true" />
          </HeaderEnd>
        </>
      );
    case 'authenticated':
      return (
        <>
          <nav className={NAV}>
            <NavLink href={ROUTES.stories} pathname={pathname}>
              My stories
            </NavLink>
            <NavLink href={ROUTES.newStory} pathname={pathname}>
              New story
            </NavLink>
          </nav>
          <HeaderEnd>
            <Account email={session.user.email} />
          </HeaderEnd>
        </>
      );
    case 'anonymous':
    case 'error':
      return (
        <HeaderEnd>
          <ThemeToggle />
        </HeaderEnd>
      );
  }
}

/** Rendered once by the root layout, so it stays mounted across navigation. */
export function Header() {
  const pathname = usePathname();
  const onAuthPage = pathname !== null && AUTH_ROUTES.includes(pathname);

  return (
    <header className="flex items-center gap-x-7 border-b border-border py-1 px-[max(var(--gutter),calc((100%_-_var(--header-width))/2_+_var(--gutter)))] narrow:grid narrow:grid-cols-[1fr_auto] narrow:[grid-template-areas:'brand_end'_'nav_nav']">
      {/* The masks and "You are": the decisions that go well and the ones that go badly. */}
      <Link
        href={ROUTES.stories}
        className="inline-flex min-h-11 shrink-0 items-center gap-2 font-serif text-[1.375rem] leading-normal font-semibold whitespace-nowrap no-underline [font-variation-settings:'opsz'_72] narrow:[grid-area:brand]"
      >
        <Image src={logo} alt="" height={36} loading="eager" className="block" />
        You are
      </Link>
      {onAuthPage ? (
        <HeaderEnd>
          <ThemeToggle />
        </HeaderEnd>
      ) : (
        <SessionParts pathname={pathname} />
      )}
    </header>
  );
}
