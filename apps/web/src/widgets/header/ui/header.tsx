import Link from 'next/link';
import type { User } from '@/entities/user';
import { LogoutButton } from '@/features/auth';
import { ROUTES } from '@/shared/config';

export function Header({ user }: { user: User }) {
  return (
    <header className="header">
      <nav className="header-nav">
        <Link href={ROUTES.stories} className="brand">
          You Are
        </Link>
        <Link href={ROUTES.stories}>My stories</Link>
        <Link href={ROUTES.newStory}>New story</Link>
      </nav>
      <span className="header-user">
        <span className="header-email">{user.email}</span>
        <LogoutButton />
      </span>
    </header>
  );
}
