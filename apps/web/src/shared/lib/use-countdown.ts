'use client';

import { useEffect, useState } from 'react';

const secondsUntil = (at: number) => Math.max(0, Math.ceil((at - Date.now()) / 1000));

/** Whole seconds left until `at` (epoch ms), updated while it runs; 0 once it has passed or when null. */
export function useCountdown(at: number | null): number {
  const [left, setLeft] = useState(() => (at === null ? 0 : secondsUntil(at)));

  useEffect(() => {
    if (at === null) {
      setLeft(0);
      return;
    }
    setLeft(secondsUntil(at));
    const timer = setInterval(() => {
      const remaining = secondsUntil(at);
      setLeft(remaining);
      if (remaining === 0) clearInterval(timer);
    }, 250);
    return () => clearInterval(timer);
  }, [at]);

  return left;
}
