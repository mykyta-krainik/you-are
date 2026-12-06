import type { ComponentProps } from 'react';
import { cn } from '@/shared/lib/utils';

/** A line of help under a control. */
export function Hint({ className, ...props }: ComponentProps<'span'>) {
  return <span className={cn('m-0 block text-[0.9rem] text-muted-foreground', className)} {...props} />;
}
