import {
  LeaderSearchResponseSchema,
  TurningPointsResponseSchema,
  type Lang,
  type LeaderCandidate,
  type TurningPointsResponse,
} from '@you-are/shared';
import { apiGet, apiPost } from '@/shared/api';

export async function searchLeaders(q: string, lang: Lang): Promise<LeaderCandidate[]> {
  const query = new URLSearchParams({ q, lang });
  return (await apiGet(`/api/leaders/search?${query}`, LeaderSearchResponseSchema)).candidates;
}

/** Cached or newly generated; the first call for a leader can take a while. */
export function getTurningPoints(candidate: LeaderCandidate, lang: Lang): Promise<TurningPointsResponse> {
  return apiPost(
    `/api/leaders/${candidate.wikiLang}/${candidate.pageId}/turning-points`,
    { lang },
    TurningPointsResponseSchema,
  );
}
