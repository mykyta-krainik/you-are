import { cn } from 'cn';
import type { ComponentProps } from 'react';

/** A placeholder block; the caller sizes it and names the wait for screen readers. */
function Skeleton({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      data-slot="skeleton"
      aria-hidden
      className={cn('animate-pulse rounded-lg bg-muted motion-reduce:animate-none', className)}
      {...props}
    />
  );
}

export { Skeleton };
