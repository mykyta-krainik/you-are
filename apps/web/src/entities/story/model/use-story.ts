'use client';

import type { StoryId } from '@you-are/shared';
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { describeError, type ErrorInfo } from '@/shared/api';
import { getSession, loadStory, subscribe } from './session-store';
import type { StorySession } from './story-session';

export type StoryView =
  | { status: 'loading' }
  | { status: 'failed'; error: ErrorInfo }
  | { status: 'ready'; session: StorySession };

/** The story session, fetched on mount unless a turn of it is streaming right now. */
export function useStory(id: StoryId): { view: StoryView; reload: () => void } {
  const session = useSyncExternalStore(
    subscribe,
    () => getSession(id),
    () => undefined,
  );
  const [error, setError] = useState<ErrorInfo | null>(null);

  const reload = useCallback(() => {
    setError(null);
    loadStory(id).catch((caught: unknown) => setError(describeError(caught)));
  }, [id]);

  useEffect(() => {
    if (getSession(id)?.stream.phase !== 'streaming') reload();
  }, [id, reload]);

  if (session) return { view: { status: 'ready', session }, reload };
  return { view: error ? { status: 'failed', error } : { status: 'loading' }, reload };
}
