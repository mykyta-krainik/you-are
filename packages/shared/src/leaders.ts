import { z } from 'zod';
import { LIMITS, type Lang } from './constants';
import { LangSchema, PageIdSchema } from './primitives';

/** Stable link to a Wikipedia article by page ID. */
export function wikiPageUrl(wikiLang: Lang, pageId: number): string {
  return `https://${wikiLang}.wikipedia.org/?curid=${pageId}`;
}

/** GET /api/leaders/search?q=&lang= */
export const LeaderSearchQuerySchema = z.object({
  q: z.string().trim().min(1).max(LIMITS.leaderNameChars),
  lang: LangSchema,
});
export type LeaderSearchQuery = z.infer<typeof LeaderSearchQuerySchema>;

/** One Wikipedia search hit. `wikiLang` is `en` when the chosen edition had no match. */
export const LeaderCandidateSchema = z.object({
  wikiLang: LangSchema,
  pageId: PageIdSchema,
  title: z.string(),
  /** Plain text, HTML already stripped by the server. */
  snippet: z.string(),
  url: z.url(),
});
export type LeaderCandidate = z.infer<typeof LeaderCandidateSchema>;

export const LeaderSearchResponseSchema = z.object({
  candidates: z.array(LeaderCandidateSchema),
});
export type LeaderSearchResponse = z.infer<typeof LeaderSearchResponseSchema>;

/** Path params of POST /api/leaders/:wikiLang/:pageId/turning-points */
export const TurningPointsParamsSchema = z.object({
  wikiLang: LangSchema,
  pageId: z.coerce.number().pipe(PageIdSchema),
});
export type TurningPointsParams = z.infer<typeof TurningPointsParamsSchema>;

/** Body of POST /api/leaders/:wikiLang/:pageId/turning-points */
export const TurningPointsRequestSchema = z.object({ lang: LangSchema });
export type TurningPointsRequest = z.infer<typeof TurningPointsRequestSchema>;

/** `title` and `description` are in the story language; `evidence` is copied from the article untranslated. */
export const TurningPointSchema = z.object({
  id: z.string().min(1).max(64),
  year: z.number().int(),
  title: z.string(),
  description: z.string(),
  evidence: z.string(),
});
export type TurningPoint = z.infer<typeof TurningPointSchema>;

/** The article the facts actually came from; differs from the request after an English fallback. */
export const WikiSourceSchema = z.object({
  wikiLang: LangSchema,
  pageId: PageIdSchema,
  title: z.string(),
  url: z.url(),
});
export type WikiSource = z.infer<typeof WikiSourceSchema>;

export const TurningPointsResponseSchema = z.object({
  leaderName: z.string(),
  source: WikiSourceSchema,
  turningPoints: z.array(TurningPointSchema),
});
export type TurningPointsResponse = z.infer<typeof TurningPointsResponseSchema>;
