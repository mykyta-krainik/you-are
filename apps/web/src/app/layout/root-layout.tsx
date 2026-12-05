import type { ReactNode } from 'react';
import { Header } from '@/widgets/header';
import { literata, onest } from '../styles/fonts';
import '../styles/globals.css';

/** The header lives here, not in the pages, so it stays mounted while the player moves between them. */
export function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${literata.variable} ${onest.variable}`}>
      <body>
        <Header />
        {children}
      </body>
    </html>
  );
}
