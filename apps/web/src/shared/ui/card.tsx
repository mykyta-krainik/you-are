import { mergeProps } from '@base-ui/react/merge-props';
import { useRender } from '@base-ui/react/use-render';
import type { ComponentProps } from 'react';
import { cn } from '@/shared/lib/utils';

/**
 * A list item's frame. Render it as the link or the button the whole item stands for:
 * `<Card render={<Link href={...} />}>`. Its parts are spans, so they are valid inside either.
 */
function Card({ className, render, ...props }: useRender.ComponentProps<'div'>) {
  return useRender({
    defaultTagName: 'div',
    render,
    props: mergeProps<'div'>(
      {
        className: cn(
          'flex w-full flex-col gap-1 rounded-lg border border-border bg-card px-5 py-4 text-left text-card-foreground no-underline [a,button]:cursor-pointer [a,button]:hover:border-input',
          className,
        ),
      },
      props,
    ),
    state: { slot: 'card' },
  });
}

function CardHeader({ className, ...props }: ComponentProps<'span'>) {
  return (
    <span data-slot="card-header" className={cn('flex items-center justify-between gap-2', className)} {...props} />
  );
}

function CardTitle({ className, ...props }: ComponentProps<'span'>) {
  return <span data-slot="card-title" className={cn('block font-bold', className)} {...props} />;
}

function CardDescription({ className, ...props }: ComponentProps<'span'>) {
  return (
    <span data-slot="card-description" className={cn('block text-[0.9rem] text-muted-foreground', className)} {...props} />
  );
}

export { Card, CardDescription, CardHeader, CardTitle };
