import { ChevronDownIcon } from 'lucide-react';
import { buttonVariants } from '@/shared/ui';

/** The Rounds button's box, shared with its placeholder so the swap moves nothing. */
export const roundsTriggerClassName = buttonVariants({ variant: 'outline' });

/**
 * What the lazily loaded round menu shows until its code arrives: the button, inert and hidden from screen readers.
 * It lives apart from round-menu.tsx so that showing it does not load Base UI's Menu.
 */
export function RoundsPlaceholder() {
  return (
    <span className={roundsTriggerClassName} aria-hidden="true">
      Rounds
      <ChevronDownIcon aria-hidden className="size-4" />
    </span>
  );
}
