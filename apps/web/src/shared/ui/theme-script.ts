/** `system` follows the OS through CSS; `light` and `dark` set `data-theme` on `<html>`, which forces `color-scheme`. */
export type ThemeMode = 'system' | 'light' | 'dark';

export const THEME_STORAGE_KEY = 'theme';

export function parseThemeMode(stored: string | null): ThemeMode {
  return stored === 'light' || stored === 'dark' ? stored : 'system';
}

/** Inlined in `<head>`: applies the stored theme while the page parses, before the first paint and before hydration. */
export const THEME_SCRIPT = `try{var t=localStorage.getItem(${JSON.stringify(THEME_STORAGE_KEY)});if(t==="light"||t==="dark")document.documentElement.setAttribute("data-theme",t)}catch(e){}`;
