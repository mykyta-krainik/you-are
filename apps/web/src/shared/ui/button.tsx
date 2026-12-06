import { Button as ButtonPrimitive } from '@base-ui/react/button';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn, type WithStringClassName } from '@/shared/lib/utils';

/**
 * `default` is the brass primary: Decide, New story, Start the story. A link that looks like a
 * button takes `buttonVariants()` on the link itself, so it keeps link semantics.
 * `cn` does not merge, so the base and a variant never set the same property.
 */
const box = 'min-h-11 border px-5 py-2';

const buttonVariants = cva(
  'inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-full whitespace-nowrap no-underline transition-colors select-none motion-reduce:transition-none disabled:cursor-not-allowed [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        default: [
          box,
          'border-primary bg-primary font-semibold text-primary-foreground disabled:border-primary-off disabled:bg-primary-off disabled:text-primary-off-foreground',
        ],
        outline: [box, 'border-border bg-transparent font-medium text-foreground hover:border-input disabled:opacity-60'],
        ghost: [box, 'border-transparent bg-transparent font-medium text-foreground hover:bg-muted disabled:opacity-60'],
        link: 'border-0 bg-transparent p-0 font-medium text-foreground underline decoration-muted-foreground underline-offset-[0.2em] hover:decoration-current',
      },
    },
    defaultVariants: { variant: 'default' },
  },
);

function Button({ className, variant, ...props }: WithStringClassName<ButtonPrimitive.Props> & VariantProps<typeof buttonVariants>) {
  return <ButtonPrimitive data-slot="button" className={cn(buttonVariants({ variant }), className)} {...props} />;
}

export { Button, buttonVariants };
