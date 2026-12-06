import type { LeaderCandidate } from '@you-are/shared';

/** Case, accents, punctuation and spacing do not make two names different: "Zoë  O'Neil" is "zoe o neil". */
export function normalizeName(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

/**
 * Puts the candidates whose whole title is the query first, keeping Wikipedia's order within each group, and says
 * which page to take without asking: the one exact title, when there is exactly one.
 *
 * Only the whole title counts. Wikipedia gives the best-known person the bare title ("Tim Cook") and qualifies the
 * others ("Tim Cook (historian)"), so the qualified titles are not exact matches for "Tim Cook" and the bare one
 * stands alone. A query that only some of the title contains ("Cook") never picks for the user.
 */
export function rankByExactTitle<T extends Pick<LeaderCandidate, 'title' | 'pageId'>>(
  query: string,
  candidates: T[],
): { candidates: T[]; exactPageId: number | null } {
  const wanted = normalizeName(query);
  const isExact = (candidate: T) => wanted !== '' && normalizeName(candidate.title) === wanted;
  const exact = candidates.filter(isExact);
  return {
    candidates: [...exact, ...candidates.filter((candidate) => !isExact(candidate))],
    exactPageId: exact.length === 1 ? exact[0]!.pageId : null,
  };
}
