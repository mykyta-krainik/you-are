import { cn } from 'cn';
import type { ComponentProps } from 'react';

/** Stacks its text over a control it wraps; on its own it names a control through `htmlFor`. */
function Label({ className, ...props }: ComponentProps<'label'>) {
  return <label data-slot="label" className={cn('flex flex-col gap-1 font-medium', className)} {...props} />;
}

export { Label };
