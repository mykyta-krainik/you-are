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

const searchReply = (hits: { pageid: number; title: string; snippet: string }[]) => () =>
  json({ batchcomplete: true, query: { searchinfo: { totalhits: hits.length }, search: hits } });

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
    expect(calls[0]!.url.searchParams.get('list')).toBe('search');
    expect(calls[0]!.url.searchParams.get('srsearch')).toBe('Коваленко');
    expect(calls[0]!.url.searchParams.get('formatversion')).toBe('2');
  });

  it('uses the base URL override for local runs', async () => {
    const { client, calls } = setup(searchReply([]), 'http://localhost:4200');
    await client.search('en', 'Marta');
    expect(calls[0]!.url.href.startsWith('http://localhost:4200/en/w/api.php?')).toBe(true);
  });

  it('returns hits with plain-text snippets', async () => {
    const { client } = setup(
      searchReply([
        {
          pageid: 1001,
          title: 'Marta Kovalenko',
          snippet: '<span class="searchmatch">Marta</span> founded &quot;Northwind&quot; &amp; co &#8212; &#x41;',
        },
      ]),
    );
    expect(await client.search('en', 'Marta')).toEqual([
      { pageId: 1001, title: 'Marta Kovalenko', snippet: 'Marta founded "Northwind" & co — A' },
    ]);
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
