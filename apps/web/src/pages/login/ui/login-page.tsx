import Link from 'next/link';
import { AuthForm } from '@/features/auth';
import { ROUTES } from '@/shared/config';

export function LoginPage() {
  return (
    <main className="narrow">
      <AuthForm mode="login" />
      <p>
        No account yet? <Link href={ROUTES.register}>Register</Link>
      </p>
    </main>
  );
}
