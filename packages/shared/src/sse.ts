import { z } from 'zod';
import { ErrorCodeSchema } from './errors';
import { RoundSchema, ScoreDeltasSchema, ScoresSchema } from './stories';
import { StoryIdSchema, StoryStatusSchema, TurnIdSchema } from './primitives';

/** Server-sent events of every streaming endpoint, one `event:` line and one JSON `data:` line per frame. */
export const StreamEventSchema = z.discriminatedUnion('event', [
  z.object({
    event: z.literal('start'),
    data: z.object({ storyId: StoryIdSchema, turnId: TurnIdSchema, round: RoundSchema }),
  }),
  z.object({
    event: z.literal('delta'),
    data: z.object({ text: z.string() }),
  }),
  z.object({
    event: z.literal('done'),
    data: z.object({
      scores: ScoresSchema.nullable(),
      scoreDeltas: ScoreDeltasSchema.nullable(),
      status: StoryStatusSchema,
    }),
  }),
  z.object({
    event: z.literal('error'),
    data: z.object({ code: ErrorCodeSchema, message: z.string(), retryable: z.boolean() }),
  }),
]);
export type StreamEvent = z.infer<typeof StreamEventSchema>;
export type StreamEventName = StreamEvent['event'];

export function encodeSseEvent(event: StreamEvent): string {
  return `event: ${event.event}\ndata: ${JSON.stringify(event.data)}\n\n`;
}
