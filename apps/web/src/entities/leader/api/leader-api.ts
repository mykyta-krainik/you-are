import {
  LeaderSearchResponseSchema,
  TurningPointsResponseSchema,
  type Lang,
  type LeaderCandidate,
  type TurningPointsResponse,
} from '@you-are/shared';
import { apiGet, apiPost } from '@/shared/api';

export type LeaderSearchResult = {
  candidates: LeaderCandidate[];
  /** The one candidate whose title is exactly the query, which can be taken without asking. */
  exact: LeaderCandidate | null;
};

export async function searchLeaders(q: string, lang: Lang): Promise<LeaderSearchResult> {
  const query = new URLSearchParams({ q, lang });
  const { candidates, exactPageId } = await apiGet(`/api/leaders/search?${query}`, LeaderSearchResponseSchema);
  return { candidates, exact: candidates.find((candidate) => candidate.pageId === exactPageId) ?? null };
}

/** Cached or newly generated; the first call for a leader can take a while. */
export function getTurningPoints(candidate: LeaderCandidate, lang: Lang): Promise<TurningPointsResponse> {
  return apiPost(
    `/api/leaders/${candidate.wikiLang}/${candidate.pageId}/turning-points`,
    { lang },
    TurningPointsResponseSchema,
  );
}
