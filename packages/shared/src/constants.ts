export const LANGS = ['en', 'uk', 'pt'] as const;
export type Lang = (typeof LANGS)[number];

export const MODES = ['realistic', 'endless'] as const;
export type Mode = (typeof MODES)[number];

export const SCORE_NAMES = ['cash', 'morale', 'reputation'] as const;
export type ScoreName = (typeof SCORE_NAMES)[number];

export const STORY_STATUSES = ['active', 'won', 'lost'] as const;
export type StoryStatus = (typeof STORY_STATUSES)[number];

export const TURN_STATUSES = ['generating', 'done', 'failed'] as const;
export type TurnStatus = (typeof TURN_STATUSES)[number];

export const SCORING = {
  start: 50,
  min: 0,
  max: 100,
  /** A round changes each score by at most this much, in either direction. */
  deltaCap: 20,
  /** Any score at or below this value loses the story. */
  lossThreshold: 10,
  /** Surviving this many decisions wins the story. */
  winRounds: 10,
} as const;

export const LIMITS = {
  decisionChars: 1000,
  leaderNameChars: 100,
  bodyBytes: 10 * 1024,
  passwordMinChars: 8,
  passwordMaxChars: 128,
  emailMaxChars: 254,
} as const;

export const META_SEPARATOR = '<<<META>>>';

export const WIKI_LICENSE = {
  name: 'CC BY-SA 4.0',
  url: 'https://creativecommons.org/licenses/by-sa/4.0/',
} as const;
