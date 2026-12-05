'use client';

import { LIMITS, type ErrorCode } from '@you-are/shared';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { ApiError } from '@/shared/api';
import { ROUTES } from '@/shared/config';
import { login, register } from '../api/auth-api';
import { switchAccount } from '../model/switch-account';

const FORMS = {
  login: {
    title: 'Log in',
    submit: 'Log in',
    passwordMin: 1,
    passwordAutoComplete: 'current-password',
    send: login,
  },
  register: {
    title: 'Create an account',
    submit: 'Register',
    passwordMin: LIMITS.passwordMinChars,
    passwordAutoComplete: 'new-password',
    send: register,
  },
};

const ERROR_TEXT: Partial<Record<ErrorCode, string>> = {
  invalid_credentials: 'Wrong email or password.',
  email_taken: 'An account with this email already exists.',
  invalid_input: `Enter a valid email and a password of ${LIMITS.passwordMinChars}-${LIMITS.passwordMaxChars} characters.`,
};

function errorText(error: unknown): string {
  if (error instanceof ApiError) return ERROR_TEXT[error.code] ?? error.message;
  return 'Something went wrong. Try again.';
}

export function AuthForm({ mode }: { mode: keyof typeof FORMS }) {
  const form = FORMS[mode];
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setPending(true);
    setError(null);
    try {
      switchAccount(await form.send({ email: String(data.get('email')), password: String(data.get('password')) }));
      router.replace(ROUTES.stories);
    } catch (caught) {
      setError(errorText(caught));
      setPending(false);
    }
  }

  return (
    <form className="card" onSubmit={onSubmit}>
      <h1>{form.title}</h1>
      <label>
        Email
        <input name="email" type="email" autoComplete="email" maxLength={LIMITS.emailMaxChars} required />
      </label>
      <label>
        Password
        <input
          name="password"
          type="password"
          autoComplete={form.passwordAutoComplete}
          minLength={form.passwordMin}
          maxLength={LIMITS.passwordMaxChars}
          required
        />
      </label>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <button type="submit" disabled={pending}>
        {pending ? 'Please wait…' : form.submit}
      </button>
    </form>
  );
}
