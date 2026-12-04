import { z } from 'zod';
import { ProviderError, type LlmProviderName, type TurningPointDraft, type TurningPointsReply } from './provider';

const YEAR = /\b(1[0-9]|20)\d{2}\b/;

const DraftSchema = z.object({
  year: z.union([z.number(), z.string()]).transform((value, ctx) => {
    const match = YEAR.exec(String(value));
    if (!match) {
      ctx.addIssue({ code: 'custom', message: 'no year' });
      return z.NEVER;
    }
    return Number(match[0]);
  }),
  title: z.string().trim().min(1),
  description: z.string().trim().min(1),
  evidence: z.string().trim().min(1),
});

const ReplySchema = z.object({
  isBusinessLeader: z.union([z.boolean(), z.enum(['true', 'false']).transform((value) => value === 'true')]),
  turningPoints: z.array(z.unknown()).default([]),
});

/** The JSON object in a model reply, tolerating code fences and prose around it. */
function extractJsonObject(text: string): unknown {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) return undefined;
  try {
    return JSON.parse(text.slice(start, end + 1));
  } catch {
    return undefined;
  }
}

/** Parses a turning-points reply. Malformed items are dropped; a malformed reply throws `invalid_output`. */
export function parseTurningPointsReply(text: string, provider: LlmProviderName): TurningPointsReply {
  const parsed = ReplySchema.safeParse(extractJsonObject(text));
  if (!parsed.success) {
    throw new ProviderError('invalid_output', provider, 'turning points reply is not the expected JSON');
  }
  const turningPoints = parsed.data.turningPoints.flatMap((item): TurningPointDraft[] => {
    const draft = DraftSchema.safeParse(item);
    return draft.success ? [draft.data] : [];
  });
  return { isBusinessLeader: parsed.data.isBusinessLeader, turningPoints };
}
