'use client';

import type { User } from '@you-are/shared';
import { useSyncExternalStore } from 'react';
import { getCurrentUser } from '../api/get-current-user';

export type SessionState =
  | { status: 'loading' }
  | { status: 'anonymous' }
  | { status: 'authenticated'; user: User }
  | { status: 'error'; message: string };

/*
 * One session for the whole tab, shared by the header and the pages, so it survives navigation.
 * The first subscriber asks the API and later ones read the answer. Only the browser writes it:
 * the server render always sees `loading`.
 */
const LOADING: SessionState = { status: 'loading' };
let session: SessionState = LOADING;
let request: Promise<void> | null = null;
/** Bumped by `setCurrentUser`, so the answer to an older request cannot undo a newer login or logout. */
let generation = 0;
const listeners = new Set<() => void>();

function publish(next: SessionState) {
  session = next;
  for (const listener of listeners) listener();
}

function settled(user: User | null): SessionState {
  return user ? { status: 'authenticated', user } : { status: 'anonymous' };
}

/** Asks the API unless the answer is in or on its way. After an error, the next subscriber asks again. */
function load() {
  if (request || session.status === 'authenticated' || session.status === 'anonymous') return;
  const asked = generation;
  request = getCurrentUser()
    .then(settled, (error: unknown): SessionState => ({
      status: 'error',
      message: error instanceof Error ? error.message : String(error),
    }))
    .then((next) => {
      if (asked !== generation) return;
      request = null;
      publish(next);
    });
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  load();
  return () => {
    listeners.delete(listener);
  };
}

/** After login, register and logout: every subscriber updates at once, with no reload. */
export function setCurrentUser(user: User | null) {
  generation++;
  request = null;
  publish(settled(user));
}

export function useCurrentUser(): SessionState {
  return useSyncExternalStore(
    subscribe,
    () => session,
    () => LOADING,
  );
}
