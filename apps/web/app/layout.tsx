import type { Metadata, Viewport } from 'next';

export { RootLayout as default } from '@/app/layout/root-layout';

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
