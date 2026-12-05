import type { ComponentProps } from 'react';
import { cn } from '@/shared/lib/utils';

/** An error in the flow: a loss-red rule at the left, the message in ink, an optional action at the end. */
function Alert({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      data-slot="alert"
      role="alert"
      className={cn(
        'my-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-l-2 border-destructive py-1 pl-4',
        className,
      )}
      {...props}
    />
  );
}

function AlertDescription({ className, ...props }: ComponentProps<'p'>) {
  return <p data-slot="alert-description" className={cn('m-0', className)} {...props} />;
}

export { Alert, AlertDescription };
