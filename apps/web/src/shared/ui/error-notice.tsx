'use client';

import { useCountdown } from '../lib';
import { Alert, AlertDescription } from './alert';
import { Button } from './button';

type Props = {
  error: { message: string; retryAt?: number | null };
  /** Shows a retry button, disabled until `retryAt`. */
  onRetry?: () => void;
  retryLabel?: string;
  pending?: boolean;
};

export function ErrorNotice({ error, onRetry, retryLabel = 'Try again', pending = false }: Props) {
  const secondsLeft = useCountdown(error.retryAt ?? null);

  return (
    <Alert>
      <AlertDescription>
        {error.message}
        {secondsLeft > 0 && ` Try again in ${secondsLeft} s.`}
      </AlertDescription>
      {onRetry && (
        <Button variant="outline" onClick={onRetry} disabled={pending || secondsLeft > 0}>
          {pending ? 'Retrying…' : retryLabel}
        </Button>
      )}
    </Alert>
  );
}
