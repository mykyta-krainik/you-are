import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { literata, onest } from '@/app/styles/fonts';
import '@/app/styles/globals.css';

export const metadata: Metadata = {
  title: 'You Are: business leader stories',
  description: 'Play through a real turning point in a business leader’s career.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${literata.variable} ${onest.variable}`}>
      <body>{children}</body>
    </html>
  );
}
