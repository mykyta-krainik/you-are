import Image from 'next/image';
import Link from 'next/link';
import type { User } from '@/entities/user';
import { LogoutButton } from '@/features/auth';
import { logo } from '@/shared/brand';
import { ROUTES } from '@/shared/config';

export function Header({ user }: { user: User }) {
  return (
    <header className="header">
      <Link href={ROUTES.stories} className="wordmark">
        <Image src={logo} alt="" height={36} loading="eager" />
        You are
      </Link>
      <nav className="header-nav">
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
