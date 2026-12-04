import Link from 'next/link';
import { AuthForm } from '@/features/auth';
import { ROUTES } from '@/shared/config';

export function RegisterPage() {
  return (
    <main className="narrow">
      <AuthForm mode="register" />
      <p>
        Already registered? <Link href={ROUTES.login}>Log in</Link>
      </p>
    </main>
  );
}
