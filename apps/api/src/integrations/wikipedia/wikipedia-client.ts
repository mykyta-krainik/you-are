import { LANGS, type Lang, type Thumbnail } from '@you-are/shared';
import { z } from 'zod';
import { DomainError } from '../../domain/errors';

/** One search hit, in Wikipedia's ranking. Disambiguation pages are never returned. */
export type WikiSearchHit = {
  pageId: number;
  title: string;
  /** Wikipedia's short description of the topic; null when the article has none. */
  description: string | null;
  /** The article's lead image; null when it has none. */
  thumbnail: Thumbnail | null;
  /** The Wikidata item of the topic, e.g. `Q172833`; null when the article has none. */
  wikidataId: string | null;
};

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
/** Wikimedia serves thumbnails at this width; the candidate card shows them at about 56 CSS pixels. */
const THUMBNAIL_WIDTH = 120;
const TIMEOUT_MS = 10_000;

// With no match the API leaves out `query` altogether, but it still says `batchcomplete`. An error body (the API
// answers those with HTTP 200 as well) has neither, so it is not mistaken for "no results".
const SearchResponseSchema = z
  .object({
    batchcomplete: z.boolean().optional(),
    error: z.unknown().optional(),
    query: z
      .object({
        pages: z
          .array(
            z.object({
              pageid: z.number().int().positive(),
              title: z.string(),
              index: z.number().int(),
              description: z.string().optional(),
              thumbnail: z
                .object({ source: z.string(), width: z.number().int().positive(), height: z.number().int().positive() })
                .optional(),
              pageprops: z.object({ disambiguation: z.unknown().optional(), wikibase_item: z.string().optional() }).optional(),
            }),
          )
          .default([]),
      })
      .optional(),
  })
  .refine((body) => body.error === undefined && (body.query !== undefined || body.batchcomplete === true));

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

  /** Only Wikimedia's own hosts, over https, so the browser never loads an image from anywhere else. */
  function acceptThumbnail(thumbnail: { source: string; width: number; height: number } | undefined): Thumbnail | null {
    if (!thumbnail) return null;
    let url: URL;
    try {
      url = new URL(thumbnail.source);
    } catch {
      return null;
    }
    const local = options.baseUrlOverride !== null && url.origin === new URL(options.baseUrlOverride).origin;
    const wikimedia = url.protocol === 'https:' && (url.hostname === 'wikimedia.org' || url.hostname.endsWith('.wikimedia.org'));
    return local || wikimedia ? { url: url.href, width: thumbnail.width, height: thumbnail.height } : null;
  }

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
      // One request: the search is the page set, so the descriptions, thumbnails and disambiguation flags come with it.
      const { query: result } = await query(
        wikiLang,
        {
          generator: 'search',
          gsrsearch: text,
          gsrlimit: String(SEARCH_LIMIT),
          prop: 'pageimages|pageprops|description',
          piprop: 'thumbnail',
          pithumbsize: String(THUMBNAIL_WIDTH),
          pilimit: String(SEARCH_LIMIT),
          ppprop: 'disambiguation|wikibase_item',
        },
        SearchResponseSchema,
      );
      return (result?.pages ?? [])
        .filter((page) => page.pageprops?.disambiguation === undefined)
        .sort((a, b) => a.index - b.index)
        .map((page) => ({
          pageId: page.pageid,
          title: page.title,
          description: page.description?.trim() || null,
          thumbnail: acceptThumbnail(page.thumbnail),
          wikidataId: page.pageprops?.wikibase_item ?? null,
        }));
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
