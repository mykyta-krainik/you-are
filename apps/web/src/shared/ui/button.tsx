import { Button as ButtonPrimitive } from '@base-ui/react/button';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from 'cn';

/**
 * `default` is the brass primary: Decide, New story, Start the story. A link that looks like a
 * button takes `buttonVariants()` on the link itself, so it keeps link semantics.
 */
const buttonVariants = cva(
  'inline-flex min-h-11 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-lg border px-3 py-2 font-medium whitespace-nowrap no-underline transition-colors select-none disabled:cursor-not-allowed [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        default:
          'border-primary bg-primary font-semibold text-primary-foreground disabled:border-primary-off disabled:bg-primary-off disabled:text-primary-off-foreground',
        outline: 'border-border bg-transparent text-foreground hover:border-input disabled:opacity-60',
        ghost: 'border-transparent bg-transparent text-foreground hover:bg-muted disabled:opacity-60',
        link: 'min-h-0 border-transparent bg-transparent px-0 text-foreground underline decoration-muted-foreground underline-offset-[0.2em] hover:decoration-current',
      },
    },
    defaultVariants: { variant: 'default' },
  },
);

function Button({ className, variant, ...props }: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return <ButtonPrimitive data-slot="button" className={cn(buttonVariants({ variant }), className)} {...props} />;
}

export { Button, buttonVariants };
