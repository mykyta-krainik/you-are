import { Literata, Onest } from 'next/font/google';

/** The narrator: wordmark, headings and the story text. The opsz axis gives headings their display cut. */
export const literata = Literata({
  subsets: ['latin', 'latin-ext', 'cyrillic'],
  axes: ['opsz'],
  display: 'swap',
  variable: '--font-literata',
});

/** The player and the chrome: typed decisions, scores, labels and buttons. */
export const onest = Onest({
  subsets: ['latin', 'latin-ext', 'cyrillic'],
  display: 'swap',
  variable: '--font-onest',
});
