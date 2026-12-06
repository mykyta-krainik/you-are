'use client';

import { useSyncExternalStore, type ReactNode } from 'react';
import { parseThemeMode, THEME_STORAGE_KEY, type ThemeMode } from './theme-script';

let current: ThemeMode | null = null;
const listeners = new Set<() => void>();

function readStored(): ThemeMode {
  try {
    return parseThemeMode(localStorage.getItem(THEME_STORAGE_KEY));
  } catch {
    return 'system';
  }
}

function getMode(): ThemeMode {
  current ??= readStored();
  return current;
}

function apply(mode: ThemeMode) {
  if (mode === 'system') document.documentElement.removeAttribute('data-theme');
  else document.documentElement.setAttribute('data-theme', mode);
}

function publish(mode: ThemeMode) {
  current = mode;
  apply(mode);
  for (const listener of listeners) listener();
}

function choose(mode: ThemeMode) {
  try {
    if (mode === 'system') localStorage.removeItem(THEME_STORAGE_KEY);
    else localStorage.setItem(THEME_STORAGE_KEY, mode);
  } catch {
    // Storage can be off or full; the choice still holds until the tab closes.
  }
  publish(mode);
}

/** A choice made in another tab arrives as a `storage` event. */
function onStorage(event: StorageEvent) {
  if (event.key === THEME_STORAGE_KEY || event.key === null) publish(readStored());
}

function subscribe(listener: () => void) {
  if (listeners.size === 0) window.addEventListener('storage', onStorage);
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) window.removeEventListener('storage', onStorage);
  };
}

const ICON = {
  width: 18,
  height: 18,
  viewBox: '0 0 20 20',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.5,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
} as const;

/** The three modes with their icons, in the order the toggle and the account menu list them. */
export const THEME_OPTIONS: { mode: ThemeMode; label: string; icon: ReactNode }[] = [
  {
    mode: 'light',
    label: 'Light',
    icon: (
      <svg {...ICON}>
        <circle cx="10" cy="10" r="3.5" />
        <path d="M10 1.5v2M10 16.5v2M1.5 10h2M16.5 10h2M4 4l1.4 1.4M14.6 14.6 16 16M4 16l1.4-1.4M14.6 5.4 16 4" />
      </svg>
    ),
  },
  {
    mode: 'system',
    label: 'System',
    icon: (
      <svg {...ICON}>
        <circle cx="10" cy="10" r="6.5" />
        <path d="M10 3.5a6.5 6.5 0 0 1 0 13z" fill="currentColor" />
      </svg>
    ),
  },
  {
    mode: 'dark',
    label: 'Dark',
    icon: (
      <svg {...ICON}>
        <path d="M16.5 12.2A7 7 0 0 1 7.8 3.5a7 7 0 1 0 8.7 8.7z" />
      </svg>
    ),
  },
];

/** The chosen mode and the way to change it: the same store behind every theme control on the page. */
export function useThemeMode(): [ThemeMode, (mode: ThemeMode) => void] {
  return [useSyncExternalStore(subscribe, getMode, () => 'system' as const), choose];
}

/**
 * System, light or dark, remembered in localStorage. The server renders `system` checked; the
 * brass mark under the active option comes from `data-theme` in CSS, so it is right before hydration.
 */
export function ThemeToggle() {
  const [mode, setMode] = useThemeMode();

  return (
    <fieldset className="theme-toggle">
      <legend className="sr-only">Theme</legend>
      {THEME_OPTIONS.map((option) => (
        <label key={option.mode} className="theme-option" data-mode={option.mode}>
          <input
            type="radio"
            name="theme"
            value={option.mode}
            className="sr-only"
            checked={mode === option.mode}
            onChange={() => setMode(option.mode)}
          />
          {option.icon}
          <span className="sr-only">{option.label}</span>
        </label>
      ))}
    </fieldset>
  );
}
