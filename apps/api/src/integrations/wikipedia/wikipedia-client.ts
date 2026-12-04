import { LANGS, type Lang } from '@you-are/shared';
import { z } from 'zod';
import { DomainError } from '../../domain/errors';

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

const SEARCH_LIMIT = 8;
const TIMEOUT_MS = 10_000;

const SearchResponseSchema = z.object({
  query: z.object({
    search: z.array(z.object({ pageid: z.number().int().positive(), title: z.string(), snippet: z.string() })),
  }),
});

const PageSchema = z.object({
  pageid: z.number().int().positive().optional(),
  title: z.string().optional(),
  missing: z.boolean().optional(),
  invalid: z.boolean().optional(),
  extract: z.string().optional(),
  langlinks: z.array(z.object({ lang: z.string(), title: z.string() })).optional(),
});

const ArticleResponseSchema = z.object({
  query: z.object({ pages: z.array(PageSchema).default([]) }),
});

const ENTITIES: Record<string, string> = { quot: '"', amp: '&', apos: "'", lt: '<', gt: '>', nbsp: ' ' };

function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (entity, name: string) => {
    if (name[0] !== '#') return ENTITIES[name.toLowerCase()] ?? entity;
    const code = name[1] === 'x' || name[1] === 'X' ? parseInt(name.slice(2), 16) : parseInt(name.slice(1), 10);
    return Number.isInteger(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : entity;
  });
}

const toPlainText = (html: string) => decodeEntities(html.replace(/<[^>]*>/g, ''));

const upstreamFailed = (cause?: unknown) => {
  const error = new DomainError('upstream_failed', 'Wikipedia request failed');
  if (cause !== undefined) error.cause = cause;
  return error;
};

export function createWikipediaClient(options: WikipediaClientOptions): WikipediaClient {
  // The host is looked up from the allow-list, never built from caller text.
  const endpoints = Object.fromEntries(
    LANGS.map((lang) => [
      lang,
      options.baseUrlOverride === null
        ? `https://${lang}.wikipedia.org/w/api.php`
        : `${options.baseUrlOverride}/${lang}/w/api.php`,
    ]),
  ) as Record<Lang, string>;

  async function query<T>(wikiLang: Lang, params: Record<string, string>, schema: z.ZodType<T>): Promise<T> {
    const endpoint = endpoints[wikiLang];
    if (!endpoint) throw upstreamFailed();
    const url = `${endpoint}?${new URLSearchParams({ action: 'query', format: 'json', formatversion: '2', ...params })}`;
    let body: unknown;
    try {
      const response = await options.fetch(url, {
        headers: { 'User-Agent': options.userAgent, 'Api-User-Agent': options.userAgent },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      body = await response.json();
    } catch (error) {
      throw upstreamFailed(error);
    }
    const parsed = schema.safeParse(body);
    if (!parsed.success) throw upstreamFailed(parsed.error);
    return parsed.data;
  }

  return {
    async search(wikiLang, text) {
      const { query: result } = await query(
        wikiLang,
        { list: 'search', srsearch: text, srlimit: String(SEARCH_LIMIT), srprop: 'snippet', utf8: '1' },
        SearchResponseSchema,
      );
      return result.search.map((hit) => ({ pageId: hit.pageid, title: hit.title, snippet: toPlainText(hit.snippet) }));
    },

    async getArticle(wikiLang, ref) {
      const { query: result } = await query(
        wikiLang,
        {
          prop: 'extracts|langlinks',
          explaintext: '1',
          exsectionformat: 'wiki',
          lllang: 'en',
          redirects: '1',
          ...('pageId' in ref ? { pageids: String(ref.pageId) } : { titles: ref.title }),
        },
        ArticleResponseSchema,
      );
      const page = result.pages[0];
      if (!page || page.missing || page.invalid || !page.pageid || !page.title || !page.extract?.trim()) return null;
      const english = wikiLang === 'en' ? undefined : page.langlinks?.find((link) => link.lang === 'en');
      return {
        wikiLang,
        pageId: page.pageid,
        title: page.title,
        extract: page.extract,
        englishTitle: english?.title ?? null,
      };
    },
  };
}
