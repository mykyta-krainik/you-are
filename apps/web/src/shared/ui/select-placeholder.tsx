import { ChevronDownIcon } from 'lucide-react';
import type { ReactNode } from 'react';

/** The trigger's box, shared with the placeholder so the swap moves nothing. */
export const selectTriggerClassName =
  'flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 rounded-lg border border-input bg-card px-5 py-2 text-left font-normal text-foreground select-none disabled:cursor-not-allowed disabled:opacity-60';

/**
 * What a lazily loaded Select shows until its code arrives: the trigger and its value, inert.
 * It lives apart from select.tsx so that showing it does not load Base UI's Select.
 */
function SelectPlaceholder({ children }: { children: ReactNode }) {
  return (
    <span data-slot="select-placeholder" className={selectTriggerClassName}>
      {children}
      <span className="flex shrink-0 text-muted-foreground">
        <ChevronDownIcon aria-hidden className="size-4" />
      </span>
    </span>
  );
}

export { SelectPlaceholder };
