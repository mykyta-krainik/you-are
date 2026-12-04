'use client';

import type { StoryId } from '@you-are/shared';
import { useState } from 'react';
import { retry, type TurnFailure } from '@/entities/story';
import { describeError, type ErrorInfo } from '@/shared/api';
import { ErrorNotice } from '@/shared/ui';

type Props = { storyId: StoryId; round: number; failure: TurnFailure; reload: () => void };

/** A turn the server lists as failed or unfinished; the retry endpoint writes it again. */
export function TurnFailed({ storyId, round, failure, reload }: Props) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<ErrorInfo | null>(null);

  async function onRetry() {
    setPending(true);
    setError(null);
    try {
      await retry(storyId, round);
    } catch (caught) {
      const info = describeError(caught);
      // The turn may have finished in the meantime; a fresh copy shows it.
      if (info.code === 'generation_in_progress' || info.code === 'wrong_round') reload();
      setError(info);
    } finally {
      setPending(false);
    }
  }

  return (
    <ErrorNotice
      error={error ?? failure}
      {...(failure.retryable ? { onRetry, retryLabel: 'Retry' } : {})}
      pending={pending}
    />
  );
}
