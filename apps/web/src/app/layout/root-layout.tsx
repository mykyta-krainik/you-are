import type { ReactNode } from 'react';
import { SessionProvider } from '@/entities/user';
import { THEME_SCRIPT } from '@/shared/ui';
import { Header } from '@/widgets/header';
import { literata, onest } from '../styles/fonts';
import { readSession } from './read-session';
import '../styles/globals.css';

/**
 * The header lives here, not in the pages, so it stays mounted while the player moves between them. The session is read
 * here too, on the server, so a hard reload paints the signed-in header and page at once; it makes every route dynamic.
 * The theme script sets `data-theme` on `<html>` before hydration, hence `suppressHydrationWarning`.
 */
export async function RootLayout({ children }: { children: ReactNode }) {
  const session = await readSession();
  return (
    <html lang="en" className={`${literata.variable} ${onest.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body>
        <SessionProvider initial={session}>
          <Header />
          {children}
        </SessionProvider>
      </body>
    </html>
  );
}
