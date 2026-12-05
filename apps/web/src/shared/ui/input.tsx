import type { ComponentProps } from 'react';
import { cn } from '@/shared/lib/utils';

/** A plain `<input>`: Base UI's Input only adds Field wiring we do not use, at about 7 KB gzip. */
function Input({ className, ...props }: ComponentProps<'input'>) {
  return (
    <input
      data-slot="input"
      className={cn(
        'min-h-11 w-full min-w-0 rounded-lg border border-input bg-card px-3 py-2 text-foreground placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-60',
        className,
      )}
      {...props}
    />
  );
}

export { Input };
