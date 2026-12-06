import Link from 'next/link';
import { AuthForm } from '@/features/auth';
import { ROUTES } from '@/shared/config';
import { Page } from '@/shared/ui';

export function RegisterPage() {
  return (
    <Page narrow>
      <AuthForm mode="register" />
      <p>
        Already registered? <Link href={ROUTES.login}>Log in</Link>
      </p>
    </Page>
  );
}
