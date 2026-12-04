import { z } from 'zod';
import { LANGS, MODES, STORY_STATUSES, TURN_STATUSES } from './constants';

export const LangSchema = z.enum(LANGS);
export const ModeSchema = z.enum(MODES);
export const StoryStatusSchema = z.enum(STORY_STATUSES);
export const TurnStatusSchema = z.enum(TURN_STATUSES);

export const UserIdSchema = z.uuid().brand<'UserId'>();
export type UserId = z.infer<typeof UserIdSchema>;

export const StoryIdSchema = z.uuid().brand<'StoryId'>();
export type StoryId = z.infer<typeof StoryIdSchema>;

export const TurnIdSchema = z.uuid().brand<'TurnId'>();
export type TurnId = z.infer<typeof TurnIdSchema>;

/** Wikipedia page ID. Only meaningful together with its `wikiLang`. */
export const PageIdSchema = z.number().int().positive();

/** ISO 8601 timestamp as sent over JSON, e.g. `2026-01-01T00:00:00.000Z`. */
export const TimestampSchema = z.iso.datetime();
