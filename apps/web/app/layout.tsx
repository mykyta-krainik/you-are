import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { literata, onest } from '@/app/styles/fonts';
import '@/app/styles/globals.css';

export const metadata: Metadata = {
  title: 'You Are: business leader stories',
  description: 'Play through a real turning point in a business leader’s career.',
};

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#EEF1EF' },
    { media: '(prefers-color-scheme: dark)', color: '#0F1B21' },
  ],
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${literata.variable} ${onest.variable}`}>
      <body>{children}</body>
    </html>
  );
}
