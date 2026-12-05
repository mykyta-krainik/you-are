import type { ReactNode } from 'react';
import { THEME_SCRIPT } from '@/shared/ui';
import { Header } from '@/widgets/header';
import { literata, onest } from '../styles/fonts';
import '../styles/globals.css';

/**
 * The header lives here, not in the pages, so it stays mounted while the player moves between them.
 * The theme script sets `data-theme` on `<html>` before hydration, hence `suppressHydrationWarning`.
 */
export function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${literata.variable} ${onest.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body>
        <Header />
        {children}
      </body>
    </html>
  );
}
