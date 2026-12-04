import { wikiPageUrl, type Lang } from '@you-are/shared';
import { DAY_MS } from '../domain/rate-limits';
import type { WikiPageRef, WikipediaClient } from '../integrations/wikipedia/wikipedia-client';
import type { CachedArticle, WikiRepository } from '../repositories/wiki-repository';

export const ARTICLE_TTL_MS = 7 * DAY_MS;

export type ArticleStoreDeps = { wiki: WikipediaClient; repo: WikiRepository; now: () => Date };

/** Wikipedia articles through the 7-day `wiki_cache` (SPEC section 9). */
export function createArticleStore({ wiki, repo, now }: ArticleStoreDeps) {
  async function fetchAndCache(wikiLang: Lang, ref: WikiPageRef): Promise<CachedArticle | null> {
    const fetched = await wiki.getArticle(wikiLang, ref);
    if (!fetched) return null;
    const article: CachedArticle = {
      ...fetched,
      url: wikiPageUrl(fetched.wikiLang, fetched.pageId),
      fetchedAt: now(),
    };
    await repo.saveArticle(article);
    return article;
  }

  return {
    /**
     * A cached copy younger than 7 days, or a fresh one. `allowStale` accepts any cached copy,
     * for callers that only need facts already used. A stale copy also stands in when Wikipedia
     * is down. Lookups by title always go to Wikipedia, since the cache is keyed by page ID.
     */
    async get(wikiLang: Lang, ref: WikiPageRef, { allowStale = false } = {}): Promise<CachedArticle | null> {
      if (!('pageId' in ref)) return fetchAndCache(wikiLang, ref);
      const cached = await repo.findArticle({ wikiLang, pageId: ref.pageId });
      if (cached && (allowStale || now().getTime() - cached.fetchedAt.getTime() < ARTICLE_TTL_MS)) return cached;
      try {
        return await fetchAndCache(wikiLang, ref);
      } catch (error) {
        if (cached) return cached;
        throw error;
      }
    },
  };
}

export type ArticleStore = ReturnType<typeof createArticleStore>;
