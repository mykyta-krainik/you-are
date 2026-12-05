'use client';

import { Radio as RadioPrimitive } from '@base-ui/react/radio';
import { RadioGroup as RadioGroupPrimitive } from '@base-ui/react/radio-group';
import type { ReactNode } from 'react';
import { cn, type WithStringClassName } from '@/shared/lib/utils';

/** Arrow keys move the choice, as with native radios. Render it as a `<fieldset>` to name it with a `<legend>`. */
function RadioGroup<Value>({ className, ...props }: WithStringClassName<RadioGroupPrimitive.Props<Value>>) {
  return (
    <RadioGroupPrimitive
      data-slot="radio-group"
      className={cn('m-0 grid min-w-0 gap-2 border-0 p-0', className)}
      {...props}
    />
  );
}

/** The dot is ink, not brass: brass stays with the player's words and the primary action. */
function RadioGroupItem({ className, ...props }: WithStringClassName<RadioPrimitive.Root.Props>) {
  return (
    <RadioPrimitive.Root
      data-slot="radio-group-item"
      className={cn(
        'relative flex size-4 shrink-0 cursor-pointer items-center justify-center rounded-full border border-input bg-card data-checked:border-foreground data-checked:bg-foreground data-disabled:cursor-not-allowed data-disabled:opacity-60',
        className,
      )}
      {...props}
    >
      <RadioPrimitive.Indicator data-slot="radio-group-indicator" className="size-1.5 rounded-full bg-card" />
    </RadioPrimitive.Root>
  );
}

/** A whole-row choice: the radio and its text in one framed label, the frame thickening when chosen. */
function RadioGroupChoice({ children, ...props }: Omit<RadioPrimitive.Root.Props, 'className'> & { children: ReactNode }) {
  return (
    <label
      data-slot="radio-group-choice"
      className="flex cursor-pointer items-start gap-3 rounded-lg border border-border bg-card px-4 py-3 has-data-checked:border-foreground has-data-checked:ring-1 has-data-checked:ring-foreground has-focus-visible:outline-2 has-focus-visible:outline-offset-3 has-focus-visible:outline-ring"
    >
      <RadioGroupItem className="mt-1 focus-visible:outline-none" {...props} />
      <span className="min-w-0">{children}</span>
    </label>
  );
}

export { RadioGroup, RadioGroupChoice, RadioGroupItem };
