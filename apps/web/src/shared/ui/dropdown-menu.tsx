'use client';

import { Menu as MenuPrimitive } from '@base-ui/react/menu';
import { CheckIcon } from 'lucide-react';
import { cn, type WithStringClassName } from '@/shared/lib/utils';

/**
 * A menu of actions on Base UI's Menu: arrow keys, type-ahead, Escape, and focus back on the trigger. It is a
 * separate file from the Select so a page that has no menu does not load it, and callers load it lazily.
 */
const DropdownMenu = MenuPrimitive.Root;

function DropdownMenuTrigger({ className, ...props }: WithStringClassName<MenuPrimitive.Trigger.Props>) {
  return <MenuPrimitive.Trigger data-slot="dropdown-menu-trigger" className={className} {...props} />;
}

type ContentProps = WithStringClassName<MenuPrimitive.Popup.Props> &
  Pick<MenuPrimitive.Positioner.Props, 'side' | 'align' | 'sideOffset'>;

/** Flips to the other side of the trigger when there is no room, so a trigger at the bottom opens upward. */
function DropdownMenuContent({ className, children, side, align, sideOffset = 6, ...props }: ContentProps) {
  return (
    <MenuPrimitive.Portal>
      <MenuPrimitive.Positioner
        {...(side ? { side } : {})}
        {...(align ? { align } : {})}
        sideOffset={sideOffset}
        className="z-50"
      >
        <MenuPrimitive.Popup
          data-slot="dropdown-menu-content"
          className={cn(
            'max-h-(--available-height) min-w-48 origin-(--transform-origin) overflow-y-auto rounded-lg border border-border bg-popover p-2 text-popover-foreground outline-none data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0 motion-reduce:animate-none',
            className,
          )}
          {...props}
        >
          {children}
        </MenuPrimitive.Popup>
      </MenuPrimitive.Positioner>
    </MenuPrimitive.Portal>
  );
}

const ITEM =
  'relative flex min-h-11 w-full cursor-pointer items-center gap-2 rounded-sm px-3 py-2 text-left select-none focus-visible:-outline-offset-2 data-disabled:pointer-events-none data-disabled:opacity-60 data-highlighted:bg-accent data-highlighted:text-accent-foreground';

function DropdownMenuItem({ className, ...props }: WithStringClassName<MenuPrimitive.Item.Props>) {
  return <MenuPrimitive.Item data-slot="dropdown-menu-item" className={cn(ITEM, className)} {...props} />;
}

const DropdownMenuGroup = MenuPrimitive.Group;

/** A heading inside a `DropdownMenuGroup`; the group is named by it for screen readers. */
function DropdownMenuLabel({ className, ...props }: WithStringClassName<MenuPrimitive.GroupLabel.Props>) {
  return (
    <MenuPrimitive.GroupLabel
      data-slot="dropdown-menu-label"
      className={cn('px-3 py-2 text-[0.875rem] text-muted-foreground', className)}
      {...props}
    />
  );
}

function DropdownMenuSeparator({ className, ...props }: WithStringClassName<MenuPrimitive.Separator.Props>) {
  return (
    <MenuPrimitive.Separator
      data-slot="dropdown-menu-separator"
      className={cn('-mx-1 my-1 h-px bg-border', className)}
      {...props}
    />
  );
}

const DropdownMenuRadioGroup = MenuPrimitive.RadioGroup;

/** One of several exclusive choices; the check marks the chosen one. */
function DropdownMenuRadioItem({ className, children, ...props }: WithStringClassName<MenuPrimitive.RadioItem.Props>) {
  return (
    <MenuPrimitive.RadioItem
      data-slot="dropdown-menu-radio-item"
      className={cn(ITEM, 'pl-9', className)}
      {...props}
    >
      <MenuPrimitive.RadioItemIndicator className="absolute left-3 flex items-center">
        <CheckIcon aria-hidden className="size-4" />
      </MenuPrimitive.RadioItemIndicator>
      {children}
    </MenuPrimitive.RadioItem>
  );
}

export {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
};
