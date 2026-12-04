import { z } from 'zod';
import { LIMITS, SCORING, type ScoreName } from './constants';
import { TurningPointSchema } from './leaders';
import {
  LangSchema,
  ModeSchema,
  PageIdSchema,
  StoryIdSchema,
  StoryStatusSchema,
  TimestampSchema,
  TurnIdSchema,
} from './primitives';

const ScoreSchema = z.number().int().min(SCORING.min).max(SCORING.max);
const ScoreDeltaSchema = z.number().int().min(-SCORING.deltaCap).max(SCORING.deltaCap);

export const ScoresSchema = z.object({
  cash: ScoreSchema,
  morale: ScoreSchema,
  reputation: ScoreSchema,
} satisfies Record<ScoreName, typeof ScoreSchema>);
export type Scores = z.infer<typeof ScoresSchema>;

/** Deltas as applied by the server, already clamped to the per-round cap. */
export const ScoreDeltasSchema = z.object({
  cash: ScoreDeltaSchema,
  morale: ScoreDeltaSchema,
  reputation: ScoreDeltaSchema,
} satisfies Record<ScoreName, typeof ScoreDeltaSchema>);
export type ScoreDeltas = z.infer<typeof ScoreDeltasSchema>;

/** Round 0 is the opening scenario. */
export const RoundSchema = z.number().int().min(0);

/** Realistic stories carry scores and can end; endless stories never do. */
const realisticState = {
  mode: z.literal('realistic'),
  status: StoryStatusSchema,
  scores: ScoresSchema,
};
const endlessState = {
  mode: z.literal('endless'),
  status: z.literal('active'),
  scores: z.null(),
};

const storyFields = {
  id: StoryIdSchema,
  lang: LangSchema,
  wikiLang: LangSchema,
  pageId: PageIdSchema,
  leaderName: z.string(),
  turningPoint: TurningPointSchema,
  createdAt: TimestampSchema,
  updatedAt: TimestampSchema,
};

export const StorySchema = z.discriminatedUnion('mode', [
  z.object({ ...storyFields, ...realisticState }),
  z.object({ ...storyFields, ...endlessState }),
]);
export type Story = z.infer<typeof StorySchema>;

const turnFields = {
  id: TurnIdSchema,
  round: RoundSchema,
  /** The decision typed in response to this turn; null until the user decides. */
  decision: z.string().nullable(),
  createdAt: TimestampSchema,
};

export const TurnSchema = z.discriminatedUnion('status', [
  z.object({
    ...turnFields,
    status: z.literal('done'),
    narrative: z.string(),
    /** Null for round 0 and in endless mode. */
    scoreDeltas: ScoreDeltasSchema.nullable(),
  }),
  z.object({
    ...turnFields,
    status: z.enum(['generating', 'failed']),
    narrative: z.null(),
    scoreDeltas: z.null(),
  }),
]);
export type Turn = z.infer<typeof TurnSchema>;

const storyListFields = {
  id: StoryIdSchema,
  lang: LangSchema,
  leaderName: z.string(),
  turningPointTitle: z.string(),
  decisionCount: z.number().int().min(0),
  createdAt: TimestampSchema,
  updatedAt: TimestampSchema,
};

export const StoryListItemSchema = z.discriminatedUnion('mode', [
  z.object({ ...storyListFields, ...realisticState }),
  z.object({ ...storyListFields, ...endlessState }),
]);
export type StoryListItem = z.infer<typeof StoryListItemSchema>;

/** GET /api/stories */
export const StoryListResponseSchema = z.object({
  stories: z.array(StoryListItemSchema),
});
export type StoryListResponse = z.infer<typeof StoryListResponseSchema>;

/** GET /api/stories/:id */
export const StoryResponseSchema = z.object({
  story: StorySchema,
  turns: z.array(TurnSchema),
});
export type StoryResponse = z.infer<typeof StoryResponseSchema>;

/** Path params of /api/stories/:id/* */
export const StoryParamsSchema = z.object({ id: StoryIdSchema });
export type StoryParams = z.infer<typeof StoryParamsSchema>;

/** POST /api/stories; responds with an SSE stream of round 0. */
export const CreateStoryRequestSchema = z.object({
  lang: LangSchema,
  wikiLang: LangSchema,
  pageId: PageIdSchema,
  turningPointId: TurningPointSchema.shape.id,
  mode: ModeSchema,
});
export type CreateStoryRequest = z.infer<typeof CreateStoryRequestSchema>;

/** POST /api/stories/:id/decisions; `round` is the round being answered. Streams round + 1. */
export const DecisionRequestSchema = z.object({
  round: RoundSchema,
  decision: z.string().trim().min(1).max(LIMITS.decisionChars),
});
export type DecisionRequest = z.infer<typeof DecisionRequestSchema>;

/** POST /api/stories/:id/retry; `round` is the failed or stale turn to regenerate. Streams it again. */
export const RetryRequestSchema = z.object({ round: RoundSchema });
export type RetryRequest = z.infer<typeof RetryRequestSchema>;
