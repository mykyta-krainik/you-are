'use client';

import type { User } from '@you-are/shared';
import type { ReactNode } from 'react';
import { createContext, useContext, useSyncExternalStore } from 'react';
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

/** What the server already knows about the visitor, so the first paint shows the right header and page. */
const ServerSession = createContext<SessionState | null>(null);

/**
 * Seeds the tab's store with the server's answer before the first render, so nothing asks again.
 * Browser only: on the server the module is shared by every request, so nothing may be written to it.
 */
function seed(initial: SessionState | null) {
  if (typeof window === 'undefined' || !initial || generation !== 0 || session !== LOADING) return;
  if (initial.status === 'authenticated' || initial.status === 'anonymous') session = initial;
}

export function SessionProvider({ initial, children }: { initial: SessionState | null; children: ReactNode }) {
  seed(initial);
  return <ServerSession value={initial}>{children}</ServerSession>;
}

export function useCurrentUser(): SessionState {
  const fromServer = useContext(ServerSession);
  const current = useSyncExternalStore(
    subscribe,
    () => session,
    () => LOADING,
  );
  // Hydration and the server render read `LOADING`; the server's answer stands in for it until the store has its own.
  return current.status === 'loading' && fromServer ? fromServer : current;
}
