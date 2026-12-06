import Link from 'next/link';
import { AuthForm } from '@/features/auth';
import { ROUTES } from '@/shared/config';
import { Page } from '@/shared/ui';

export function LoginPage() {
  return (
    <Page narrow>
      <AuthForm mode="login" />
      <p>
        No account yet? <Link href={ROUTES.register}>Register</Link>
      </p>
    </Page>
  );
}
