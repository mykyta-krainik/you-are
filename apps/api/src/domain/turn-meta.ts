import { z } from 'zod';
import type { ProposedDeltas } from './scoring';

export type TurnMeta = { summary: string; scoreDeltas: ProposedDeltas | null };

/** About 150 words in any of the story languages, with slack; longer summaries are cut. */
export const SUMMARY_MAX_CHARS = 1500;

const DeltaSchema = z.union([
  z.number(),
  z
    .string()
    .trim()
    .regex(/^[+-]?\d+(\.\d+)?$/)
    .transform(Number),
]);

const MetaSchema = z.object({
  summary: z.string().trim().min(1),
  scoreDeltas: z.object({ cash: DeltaSchema, morale: DeltaSchema, reputation: DeltaSchema }).optional(),
});

/** The outermost `{...}` in model text, tolerating code fences or prose around it. */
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

/**
 * Validates the metadata that follows the separator. Returns null when it is missing or
 * invalid, which triggers one repair call. `scoreDeltas` is required only when requested
 * and ignored otherwise.
 */
export function parseTurnMeta(raw: string | null, wantsDeltas: boolean): TurnMeta | null {
  if (raw === null) return null;
  const parsed = MetaSchema.safeParse(extractJsonObject(raw));
  if (!parsed.success) return null;
  const { summary, scoreDeltas } = parsed.data;
  if (wantsDeltas && !scoreDeltas) return null;
  return { summary: summary.slice(0, SUMMARY_MAX_CHARS), scoreDeltas: wantsDeltas ? (scoreDeltas ?? null) : null };
}
