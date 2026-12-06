'use client';

import { useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import { scrolledUp, type ScrollMetrics } from './follow-bottom';

const metrics = (): ScrollMetrics => ({ top: window.scrollY, height: document.documentElement.scrollHeight });

function scrollToBottom(behavior: ScrollBehavior) {
  window.scrollTo({ top: document.documentElement.scrollHeight, behavior });
}

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * `pin()` (on submit) scrolls to the bottom, smoothly unless motion is reduced, and from then on the page keeps
 * following whatever `growth` says the feed has become, until the reader scrolls up or `unpin()` is called. The
 * following stops by itself when the stream ends (`streaming` false), so the next submit starts it again.
 * A submit that fails before any text arrives leaves it pinned until the reader scrolls.
 */
export function useFollowBottom(growth: string, streaming: boolean) {
  const pinned = useRef(false);
  const last = useRef<ScrollMetrics | null>(null);

  useEffect(() => {
    last.current = metrics();
    function onScroll() {
      const now = metrics();
      if (last.current && scrolledUp(last.current, now)) pinned.current = false;
      last.current = now;
    }
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Text arrives in small pieces, so each step is an instant jump: a smooth one would trail behind the stream.
  useLayoutEffect(() => {
    if (pinned.current) scrollToBottom('auto');
  }, [growth]);

  useEffect(() => {
    if (!streaming) pinned.current = false;
  }, [streaming]);

  const pin = useCallback(() => {
    pinned.current = true;
    scrollToBottom(reducedMotion() ? 'auto' : 'smooth');
  }, []);
  const unpin = useCallback(() => {
    pinned.current = false;
  }, []);
  return { pin, unpin };
}
