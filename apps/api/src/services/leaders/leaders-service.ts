import {
  wikiPageUrl,
  type Lang,
  type LeaderSearchQuery,
  type LeaderSearchResponse,
  type TurningPoint,
  type TurningPointsParams,
  type TurningPointsResponse,
  type UserId,
} from '@you-are/shared';
import { containsEvidence, selectArticleText, SHORT_ARTICLE_CHARS } from '../../domain/article-text';
import { DomainError } from '../../domain/errors';
import { rankByExactTitle } from '../../domain/leader-match';
import type { LlmGateway } from '../../integrations/llm/fallback';
import type { WikipediaClient } from '../../integrations/wikipedia/wikipedia-client';
import type { CachedArticle, WikiRepository } from '../../repositories/wiki-repository';
import type { ArticleStore } from '../articles';

export type LeadersServiceDeps = {
  wiki: WikipediaClient;
  articles: ArticleStore;
  repo: WikiRepository;
  /** The LLM gateway that counts every request against this user's limits. */
  llmFor: (userId: UserId) => LlmGateway;
};

const MIN_TURNING_POINTS = 2;
const MAX_TURNING_POINTS = 3;
const TURNING_POINT_ATTEMPTS = 2;

export function createLeadersService({ wiki, articles, repo, llmFor }: LeadersServiceDeps) {
  /** The article the facts come from: English instead of a short article that links to one. */
  async function sourceFor(picked: CachedArticle): Promise<CachedArticle> {
    if (picked.wikiLang === 'en' || picked.extract.length >= SHORT_ARTICLE_CHARS || !picked.englishTitle) {
      return picked;
    }
    return (await articles.get('en', { title: picked.englishTitle })) ?? picked;
  }

  /** Asks the model for turning points and keeps those whose evidence is in the article; retries once. */
  async function generate(userId: UserId, picked: CachedArticle, source: CachedArticle, lang: Lang) {
    const llm = llmFor(userId);
    const input = {
      leaderName: picked.title,
      articleText: selectArticleText(source.extract, source.wikiLang),
      articleLang: source.wikiLang,
      lang,
    };
    for (let attempt = 1; attempt <= TURNING_POINT_ATTEMPTS; attempt += 1) {
      const reply = await llm.generateTurningPoints(input).catch((error: unknown) => {
        if (attempt < TURNING_POINT_ATTEMPTS && error instanceof DomainError && error.code === 'upstream_failed') {
          return null;
        }
        throw error;
      });
      if (!reply) continue;
      if (!reply.isBusinessLeader) {
        throw new DomainError('not_a_business_leader', `${picked.title} does not look like a business leader`);
      }
      const verified = reply.turningPoints.filter((item) => containsEvidence(source.extract, item.evidence));
      if (verified.length >= MIN_TURNING_POINTS) {
        return verified.slice(0, MAX_TURNING_POINTS).map(
          (item, index): TurningPoint => ({
            id: `tp${index + 1}`,
            year: Math.trunc(item.year),
            title: item.title,
            description: item.description,
            evidence: item.evidence,
          }),
        );
      }
    }
    throw new DomainError('upstream_failed', 'Could not find turning points backed by the article, try again');
  }

  return {
    /**
     * Searches the chosen edition, then English when it has no match (SPEC section 9). `exactPageId` names the one
     * candidate the client may take without asking.
     */
    async search({ q, lang }: LeaderSearchQuery): Promise<LeaderSearchResponse> {
      let wikiLang = lang;
      let hits = await wiki.search(wikiLang, q);
      if (hits.length === 0 && lang !== 'en') {
        wikiLang = 'en';
        hits = await wiki.search(wikiLang, q);
      }
      return rankByExactTitle(
        q,
        hits.map((hit) => ({ wikiLang, ...hit, url: wikiPageUrl(wikiLang, hit.pageId) })),
      );
    },

    /** Cached per (wikiLang, pageId, lang); otherwise generated from the source article. */
    async turningPoints(
      userId: UserId,
      { wikiLang, pageId }: TurningPointsParams,
      lang: Lang,
    ): Promise<TurningPointsResponse> {
      const key = { wikiLang, pageId, lang };
      const cached = await repo.findTurningPoints(key);
      const picked = await articles.get(wikiLang, { pageId }, { allowStale: cached !== null });
      if (!picked) throw new DomainError('not_found', 'No Wikipedia article with that ID');

      let stored = cached;
      let source = cached
        ? await articles.get(cached.source.wikiLang, { pageId: cached.source.pageId }, { allowStale: true })
        : null;
      if (!stored || !source) {
        source = await sourceFor(picked);
        const items = await generate(userId, picked, source, lang);
        stored = await repo.saveTurningPoints(key, {
          source: { wikiLang: source.wikiLang, pageId: source.pageId },
          items,
        });
      }
      return {
        leaderName: picked.title,
        source: { wikiLang: source.wikiLang, pageId: source.pageId, title: source.title, url: source.url },
        turningPoints: stored.items,
      };
    },
  };
}

export type LeadersService = ReturnType<typeof createLeadersService>;
