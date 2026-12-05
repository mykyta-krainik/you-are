import { cva, type VariantProps } from 'class-variance-authority';
import type { ComponentProps } from 'react';
import { cn } from '@/shared/lib/utils';

/** A quiet pill: the frame is a hairline, colour only repeats what the text already says. */
const badgeVariants = cva(
  'inline-block rounded-full border border-border px-2 py-[0.05rem] text-[0.8rem] leading-normal font-semibold whitespace-nowrap',
  {
    variants: {
      variant: {
        default: 'text-foreground',
        gain: 'text-gain',
        loss: 'text-destructive',
      },
    },
    defaultVariants: { variant: 'default' },
  },
);

function Badge({ className, variant, ...props }: ComponentProps<'span'> & VariantProps<typeof badgeVariants>) {
  return <span data-slot="badge" className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge };
