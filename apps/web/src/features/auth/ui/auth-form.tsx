'use client';

import { LIMITS, type ErrorCode } from '@you-are/shared';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { ApiError } from '@/shared/api';
import { logo } from '@/shared/brand';
import { ROUTES } from '@/shared/config';
import { Button, ErrorNotice, Input, Label, PasswordInput } from '@/shared/ui';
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
    <form className="flex flex-col gap-3" onSubmit={onSubmit}>
      <Image src={logo} alt="" height={96} loading="eager" className="mb-2 block self-start" />
      <h1>{form.title}</h1>
      <Label>
        Email
        <Input name="email" type="email" autoComplete="email" maxLength={LIMITS.emailMaxChars} required />
      </Label>
      <div className="flex flex-col gap-1">
        <Label htmlFor="password">Password</Label>
        <PasswordInput
          id="password"
          name="password"
          autoComplete={form.passwordAutoComplete}
          minLength={form.passwordMin}
          maxLength={LIMITS.passwordMaxChars}
          required
        />
      </div>
      {error && <ErrorNotice error={{ message: error }} />}
      <Button type="submit" variant="outline" disabled={pending}>
        {pending ? 'Please wait…' : form.submit}
      </Button>
    </form>
  );
}
