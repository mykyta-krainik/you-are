'use client';

import { useCountdown } from '../lib';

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
    <div className="notice notice-error" role="alert">
      <p>
        {error.message}
        {secondsLeft > 0 && ` Try again in ${secondsLeft} s.`}
      </p>
      {onRetry && (
        <button type="button" onClick={onRetry} disabled={pending || secondsLeft > 0}>
          {pending ? 'Retrying…' : retryLabel}
        </button>
      )}
    </div>
  );
}
