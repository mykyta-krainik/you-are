import Link from 'next/link';
import type { User } from '@/entities/user';
import { LogoutButton } from '@/features/auth';
import { ROUTES } from '@/shared/config';

export function Header({ user }: { user: User }) {
  return (
    <header className="header">
      <Link href={ROUTES.stories} className="brand">
        You Are
      </Link>
      <span className="header-user">
        <span>{user.email}</span>
        <LogoutButton />
      </span>
    </header>
  );
}
