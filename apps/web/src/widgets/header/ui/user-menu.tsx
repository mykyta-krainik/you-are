'use client';

import { useLogout } from '@/features/auth';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  THEME_OPTIONS,
  useThemeMode,
} from '@/shared/ui';
import { AVATAR_CLASS, initialOf } from './avatar';

/**
 * The account: who is signed in, the theme, and Log out, behind the avatar. Loaded lazily by the header,
 * because Base UI's Menu is too much to ship on every page for a menu that is closed.
 */
export function UserMenu({ email }: { email: string }) {
  const [mode, setMode] = useThemeMode();
  const { logOut, pending } = useLogout();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`Account menu, ${email}`}
        className={`${AVATAR_CLASS} cursor-pointer hover:border-input data-popup-open:border-input`}
      >
        {initialOf(email)}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <div role="presentation" className="px-3 py-2">
          <span className="block text-[0.875rem] text-muted-foreground">Signed in as</span>
          <span className="block max-w-64 truncate">{email}</span>
        </div>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuLabel>Theme</DropdownMenuLabel>
          <DropdownMenuRadioGroup
            value={mode}
            onValueChange={(value) => {
              const chosen = THEME_OPTIONS.find((option) => option.mode === value);
              if (chosen) setMode(chosen.mode);
            }}
          >
            {THEME_OPTIONS.map((option) => (
              <DropdownMenuRadioItem key={option.mode} value={option.mode}>
                {option.icon}
                {option.label}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => void logOut()} disabled={pending}>
          Log out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
