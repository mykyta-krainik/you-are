import { describe, expect, it } from 'vitest';
import { createWikipediaClient } from './wikipedia-client';

type Call = { url: URL; headers: Headers };

function setup(reply: (url: URL) => Response, baseUrlOverride: string | null = null) {
  const calls: Call[] = [];
  const fetch: typeof globalThis.fetch = async (input, init) => {
    const url = new URL(String(input));
    calls.push({ url, headers: new Headers(init?.headers) });
    return reply(url);
  };
  const client = createWikipediaClient({ userAgent: 'test-agent/1.0 (contact: test)', fetch, baseUrlOverride });
  return { client, calls };
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

type Page = {
  pageid: number;
  title: string;
  index: number;
  description?: string;
  thumbnail?: { source: string; width: number; height: number };
  pageprops?: { disambiguation?: string; wikibase_item?: string };
};

const searchReply = (pages: Page[]) => () => json({ batchcomplete: true, query: { pages } });
const THUMB = 'https://thumb.wikimedia.org/wikipedia/commons/thumb/1/10/Tim_Cook.jpg/120px-Tim_Cook.jpg';

describe('wikipedia client', () => {
  it('queries the edition of the requested language with the configured user agent', async () => {
    const { client, calls } = setup(searchReply([]));
    await client.search('uk', 'Коваленко');
    await client.search('pt', 'Almeida');

    expect(calls.map((c) => `${c.url.origin}${c.url.pathname}`)).toEqual([
      'https://uk.wikipedia.org/w/api.php',
      'https://pt.wikipedia.org/w/api.php',
    ]);
    expect(calls[0]!.headers.get('user-agent')).toBe('test-agent/1.0 (contact: test)');
    expect(calls[0]!.url.searchParams.get('generator')).toBe('search');
    expect(calls[0]!.url.searchParams.get('gsrsearch')).toBe('Коваленко');
    expect(calls[0]!.url.searchParams.get('formatversion')).toBe('2');
  });

  it('uses the base URL override for local runs', async () => {
    const { client, calls } = setup(searchReply([]), 'http://localhost:4200');
    await client.search('en', 'Marta');
    expect(calls[0]!.url.href.startsWith('http://localhost:4200/en/w/api.php?')).toBe(true);
  });

  it('returns hits in ranking order with their description and thumbnail', async () => {
    const { client } = setup(
      searchReply([
        { pageid: 2, title: 'Steve Jobs', index: 2, description: ' American inventor and businessman ' },
        {
          pageid: 1,
          title: 'Tim Cook',
          index: 1,
          description: 'American business executive (born 1960)',
          thumbnail: { source: THUMB, width: 120, height: 150 },
          pageprops: { wikibase_item: 'Q265852' },
        },
      ]),
    );
    expect(await client.search('en', 'Tim Cook')).toEqual([
      {
        pageId: 1,
        title: 'Tim Cook',
        description: 'American business executive (born 1960)',
        thumbnail: { url: THUMB, width: 120, height: 150 },
        wikidataId: 'Q265852',
      },
      { pageId: 2, title: 'Steve Jobs', description: 'American inventor and businessman', thumbnail: null, wikidataId: null },
    ]);
  });

  it('asks for descriptions, thumbnails, disambiguation flags and Wikidata items in the same request', async () => {
    const { client, calls } = setup(searchReply([]));
    await client.search('en', 'Tim Cook');
    const params = calls[0]!.url.searchParams;
    expect(calls).toHaveLength(1);
    expect(params.get('prop')).toBe('pageimages|pageprops|description');
    expect(params.get('piprop')).toBe('thumbnail');
    expect(params.get('ppprop')).toBe('disambiguation|wikibase_item');
  });

  it('drops disambiguation pages', async () => {
    const { client } = setup(
      searchReply([
        { pageid: 1, title: 'John Smith', index: 1, description: 'Topics referred to by the same term', pageprops: { disambiguation: '' } },
        { pageid: 2, title: 'John Smith (actor)', index: 2 },
      ]),
    );
    expect((await client.search('en', 'John Smith')).map((hit) => hit.title)).toEqual(['John Smith (actor)']);
  });

  it('does not mistake an error body for no hits', async () => {
    const { client } = setup(() => json({ error: { code: 'ratelimited', info: 'slow down' } }));
    await expect(client.search('en', 'x')).rejects.toMatchObject({ code: 'upstream_failed' });
  });

  it('treats a response without `query` as no hits', async () => {
    const { client } = setup(() => json({ batchcomplete: true }));
    expect(await client.search('en', 'qzxwv')).toEqual([]);
  });

  it('keeps a hit but drops a thumbnail that is not served by Wikimedia over https', async () => {
    const { client } = setup(
      searchReply([
        { pageid: 1, title: 'A', index: 1, thumbnail: { source: 'https://evil.example/a.jpg', width: 1, height: 1 } },
        { pageid: 2, title: 'B', index: 2, thumbnail: { source: 'http://upload.wikimedia.org/b.jpg', width: 1, height: 1 } },
        { pageid: 3, title: 'C', index: 3, thumbnail: { source: 'https://wikimedia.org.evil.example/c.jpg', width: 1, height: 1 } },
        { pageid: 4, title: 'D', index: 4, thumbnail: { source: 'not a url', width: 1, height: 1 } },
      ]),
    );
    const hits = await client.search('en', 'x');
    expect(hits.map((hit) => hit.title)).toEqual(['A', 'B', 'C', 'D']);
    expect(hits.map((hit) => hit.thumbnail)).toEqual([null, null, null, null]);
  });

  it('accepts thumbnails served by the local override host only when the override is set', async () => {
    const page: Page = { pageid: 1, title: 'A', index: 1, thumbnail: { source: 'http://localhost:4200/thumb/1.svg', width: 120, height: 150 } };
    expect((await setup(searchReply([page]), 'http://localhost:4200').client.search('en', 'x'))[0]!.thumbnail).not.toBeNull();
    expect((await setup(searchReply([page])).client.search('en', 'x'))[0]!.thumbnail).toBeNull();
  });

  it('fetches an article by page id with its English language link', async () => {
    const { client, calls } = setup(() =>
      json({
        batchcomplete: true,
        query: {
          pages: [
            {
              pageid: 2001,
              ns: 0,
              title: 'Марта Коваленко',
              extract: 'Марта Коваленко — підприємиця.\n\n== Кар\'єра ==\nУ 1998 році...',
              langlinks: [{ lang: 'en', title: 'Marta Kovalenko' }],
            },
          ],
        },
      }),
    );
    const article = await client.getArticle('uk', { pageId: 2001 });

    expect(article).toEqual({
      wikiLang: 'uk',
      pageId: 2001,
      title: 'Марта Коваленко',
      extract: 'Марта Коваленко — підприємиця.\n\n== Кар\'єра ==\nУ 1998 році...',
      englishTitle: 'Marta Kovalenko',
    });
    const params = calls[0]!.url.searchParams;
    expect(params.get('pageids')).toBe('2001');
    expect(params.get('prop')).toBe('extracts|langlinks');
    expect(params.get('explaintext')).toBe('1');
    expect(params.get('lllang')).toBe('en');
  });

  it('looks an article up by title', async () => {
    const { client, calls } = setup(() =>
      json({ query: { pages: [{ pageid: 1001, ns: 0, title: 'Marta Kovalenko', extract: 'Text.' }] } }),
    );
    const article = await client.getArticle('en', { title: 'Marta Kovalenko' });

    expect(calls[0]!.url.searchParams.get('titles')).toBe('Marta Kovalenko');
    expect(calls[0]!.url.searchParams.has('pageids')).toBe(false);
    expect(article).toMatchObject({ pageId: 1001, englishTitle: null });
  });

  it('returns null for a missing page or an empty extract', async () => {
    const missing = setup(() => json({ query: { pages: [{ pageid: 999, missing: true }] } }));
    expect(await missing.client.getArticle('en', { pageId: 999 })).toBeNull();

    const missingTitle = setup(() => json({ query: { pages: [{ ns: 0, title: 'Nobody', missing: true }] } }));
    expect(await missingTitle.client.getArticle('en', { title: 'Nobody' })).toBeNull();

    const empty = setup(() => json({ query: { pages: [{ pageid: 5, ns: 0, title: 'Stub', extract: '  ' }] } }));
    expect(await empty.client.getArticle('en', { pageId: 5 })).toBeNull();
  });

  it('reports HTTP, network and malformed responses as an upstream failure', async () => {
    const failures = [
      () => json({ error: 'boom' }, 500),
      () => json({ error: { code: 'badvalue', info: 'nope' } }),
      () => new Response('<html>not json</html>'),
      () => {
        throw new TypeError('fetch failed');
      },
    ];
    for (const reply of failures) {
      const { client } = setup(reply);
      await expect(client.search('en', 'x')).rejects.toMatchObject({ code: 'upstream_failed' });
      await expect(client.getArticle('en', { pageId: 1 })).rejects.toMatchObject({ code: 'upstream_failed' });
    }
  });
});
