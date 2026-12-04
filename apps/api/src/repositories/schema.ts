import { sql } from 'drizzle-orm';
import {
  check,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';
import {
  LANGS,
  MODES,
  STORY_STATUSES,
  TURN_STATUSES,
  type ScoreDeltas,
  type Scores,
  type StoryId,
  type TurnId,
  type TurningPoint,
  type UserId,
} from '@you-are/shared';

const timestamptz = (name: string) => timestamp(name, { withTimezone: true });

export const langEnum = pgEnum('lang', LANGS);
export const storyModeEnum = pgEnum('story_mode', MODES);
export const storyStatusEnum = pgEnum('story_status', STORY_STATUSES);
export const turnStatusEnum = pgEnum('turn_status', TURN_STATUSES);

export const users = pgTable(
  'users',
  {
    id: uuid('id').primaryKey().defaultRandom().$type<UserId>(),
    email: text('email').notNull().unique(),
    passwordHash: text('password_hash').notNull(),
    generatingUntil: timestamptz('generating_until'),
    createdAt: timestamptz('created_at').notNull().defaultNow(),
  },
  (t) => [check('users_email_lowercase', sql`${t.email} = lower(${t.email})`)],
);

export const authSessions = pgTable(
  'auth_sessions',
  {
    tokenHash: text('token_hash').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' })
      .$type<UserId>(),
    expiresAt: timestamptz('expires_at').notNull(),
  },
  (t) => [index('auth_sessions_user_id_idx').on(t.userId)],
);

export const wikiCache = pgTable(
  'wiki_cache',
  {
    wikiLang: langEnum('wiki_lang').notNull(),
    pageId: integer('page_id').notNull(),
    title: text('title').notNull(),
    url: text('url').notNull(),
    extract: text('extract').notNull(),
    /** Title of the linked English article; drives the short-article fallback (SPEC section 9). */
    englishTitle: text('english_title'),
    fetchedAt: timestamptz('fetched_at').notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.wikiLang, t.pageId] })],
);

/**
 * Keyed by the article the user picked. `source_*` names the article the facts came from,
 * which is the English one after a short-article fallback (SPEC section 9).
 */
export const turningPoints = pgTable(
  'turning_points',
  {
    wikiLang: langEnum('wiki_lang').notNull(),
    pageId: integer('page_id').notNull(),
    lang: langEnum('lang').notNull(),
    sourceWikiLang: langEnum('source_wiki_lang').notNull(),
    sourcePageId: integer('source_page_id').notNull(),
    items: jsonb('items').notNull().$type<TurningPoint[]>(),
    createdAt: timestamptz('created_at').notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.wikiLang, t.pageId, t.lang] })],
);

export const stories = pgTable(
  'stories',
  {
    id: uuid('id').primaryKey().defaultRandom().$type<StoryId>(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' })
      .$type<UserId>(),
    lang: langEnum('lang').notNull(),
    wikiLang: langEnum('wiki_lang').notNull(),
    pageId: integer('page_id').notNull(),
    leaderName: text('leader_name').notNull(),
    turningPoint: jsonb('turning_point').notNull().$type<TurningPoint>(),
    mode: storyModeEnum('mode').notNull(),
    scores: jsonb('scores').$type<Scores>(),
    summary: text('summary').notNull().default(''),
    status: storyStatusEnum('status').notNull().default('active'),
    createdAt: timestamptz('created_at').notNull().defaultNow(),
    updatedAt: timestamptz('updated_at').notNull().defaultNow(),
  },
  (t) => [
    index('stories_user_updated_idx').on(t.userId, t.updatedAt.desc()),
    check('stories_scores_match_mode', sql`(${t.mode} = 'realistic') = (${t.scores} is not null)`),
    check('stories_endless_stays_active', sql`${t.mode} = 'realistic' or ${t.status} = 'active'`),
  ],
);

export const turns = pgTable(
  'turns',
  {
    id: uuid('id').primaryKey().defaultRandom().$type<TurnId>(),
    storyId: uuid('story_id')
      .notNull()
      .references(() => stories.id, { onDelete: 'cascade' })
      .$type<StoryId>(),
    round: integer('round').notNull(),
    narrative: text('narrative'),
    decision: text('decision'),
    scoreDeltas: jsonb('score_deltas').$type<ScoreDeltas>(),
    status: turnStatusEnum('status').notNull().default('generating'),
    createdAt: timestamptz('created_at').notNull().defaultNow(),
  },
  (t) => [
    unique('turns_story_round_unique').on(t.storyId, t.round),
    check('turns_round_non_negative', sql`${t.round} >= 0`),
    check('turns_done_has_narrative', sql`${t.status} <> 'done' or ${t.narrative} is not null`),
  ],
);

export const rateLimits = pgTable(
  'rate_limits',
  {
    key: text('key').notNull(),
    windowStart: timestamptz('window_start').notNull(),
    count: integer('count').notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.key, t.windowStart] })],
);
