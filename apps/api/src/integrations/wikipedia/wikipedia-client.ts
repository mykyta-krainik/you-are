import type { Lang } from '@you-are/shared';

/** One search hit; `snippet` is plain text with Wikipedia's HTML highlighting stripped. */
export type WikiSearchHit = { pageId: number; title: string; snippet: string };

export type WikiArticle = {
  wikiLang: Lang;
  pageId: number;
  title: string;
  /** Plain-text extract with `== Section ==` headings kept, so sections can be reordered. */
  extract: string;
  /** Title of the English edition's article from the language links; null for `en` or when unlinked. */
  englishTitle: string | null;
};

export type WikiPageRef = { pageId: number } | { title: string };

export interface WikipediaClient {
  search(wikiLang: Lang, query: string): Promise<WikiSearchHit[]>;
  /** Null when the page does not exist. Throws `DomainError('upstream_failed')` on network or HTTP failure. */
  getArticle(wikiLang: Lang, ref: WikiPageRef): Promise<WikiArticle | null>;
}

export type WikipediaClientOptions = {
  userAgent: string;
  fetch: typeof fetch;
  /** Dev and test only: `${base}/${wikiLang}/w/api.php` instead of `https://${wikiLang}.wikipedia.org/w/api.php`. */
  baseUrlOverride: string | null;
};
