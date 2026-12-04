import type { Lang, Mode } from '@you-are/shared';

export const ROUTES = {
  login: '/login',
  register: '/register',
  stories: '/stories',
  newStory: '/stories/new',
  story: (id: string) => `/stories/${id}`,
  streamProbe: '/dev/stream',
} as const;

export const LANG_NAMES: Record<Lang, string> = {
  en: 'English',
  uk: 'Ukrainian',
  pt: 'Portuguese',
};

export const MODE_NAMES: Record<Mode, string> = {
  realistic: 'Realistic',
  endless: 'Endless',
};
