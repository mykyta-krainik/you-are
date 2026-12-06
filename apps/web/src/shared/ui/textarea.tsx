import { cva, type VariantProps } from 'class-variance-authority';
import type { ComponentProps } from 'react';
import { cn } from '@/shared/lib/utils';

/** `ruled` is the decision box on the story page: a ruled line in the flow, not a form card. */
const textareaVariants = cva('min-h-11 w-full font-normal placeholder:text-muted-foreground disabled:cursor-not-allowed', {
  variants: {
    variant: {
      default: 'resize-y rounded-lg border border-input bg-card px-5 py-3 disabled:opacity-60',
      ruled:
        'field-sizing-content resize-none rounded-none border-0 border-b border-input bg-transparent px-0 py-2 text-[1.0625rem] leading-[1.6]',
    },
  },
  defaultVariants: { variant: 'default' },
});

function Textarea({ className, variant, ...props }: ComponentProps<'textarea'> & VariantProps<typeof textareaVariants>) {
  return <textarea data-slot="textarea" className={cn(textareaVariants({ variant }), className)} {...props} />;
}

export { Textarea };
