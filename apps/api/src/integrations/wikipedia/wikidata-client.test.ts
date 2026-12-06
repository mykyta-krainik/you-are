import { describe, expect, it } from 'vitest';
import { createWikidataClient } from './wikidata-client';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

const claim = (id: string, rank = 'normal') => ({
  rank,
  mainsnak: { snaktype: 'value', datavalue: { value: { 'entity-type': 'item', id }, type: 'wikibase-entityid' } },
});

function setup(reply: () => Response | Promise<Response>) {
  const urls: URL[] = [];
  const headers: Headers[] = [];
  const fetch: typeof globalThis.fetch = async (input, init) => {
    urls.push(new URL(String(input)));
    headers.push(new Headers(init?.headers));
    return reply();
  };
  return { client: createWikidataClient({ userAgent: 'test-agent/1.0', fetch, baseUrlOverride: null }), urls, headers };
}

describe('wikidata client', () => {
  it('asks only for the instance-of claims of the item, with the configured user agent', async () => {
    const { client, urls, headers } = setup(() => json({ claims: { P31: [claim('Q5')] } }));
    await client.isHuman('Q265852');

    expect(urls).toHaveLength(1);
    const first = urls[0]!;
    expect(first.origin + first.pathname).toBe('https://www.wikidata.org/w/api.php');
    expect(first.searchParams.get('action')).toBe('wbgetclaims');
    expect(first.searchParams.get('entity')).toBe('Q265852');
    expect(first.searchParams.get('property')).toBe('P31');
    expect(headers[0]!.get('user-agent')).toBe('test-agent/1.0');
  });

  it('says human for an instance of Q5 and not human for anything else', async () => {
    expect(await setup(() => json({ claims: { P31: [claim('Q5')] } })).client.isHuman('Q1')).toBe(true);
    expect(await setup(() => json({ claims: { P31: [claim('Q23691')] } })).client.isHuman('Q2')).toBe(false);
  });

  it('reads a human among several instance-of claims, and ignores a deprecated one', async () => {
    const several = setup(() => json({ claims: { P31: [claim('Q215627'), claim('Q5')] } }));
    expect(await several.client.isHuman('Q1')).toBe(true);
    const deprecated = setup(() => json({ claims: { P31: [claim('Q5', 'deprecated'), claim('Q4167410')] } }));
    expect(await deprecated.client.isHuman('Q2')).toBe(false);
  });

  it('gives no answer when Wikidata cannot say, so the page is never taken for a non-person', async () => {
    const unsayable: Array<() => Response | Promise<Response>> = [
      () => json({ error: { code: 'no-such-entity' } }),
      () => json({ claims: {} }),
      () => json({ nope: true }),
      () => new Response('rate limited', { status: 429 }),
      () => {
        throw new Error('network down');
      },
    ];
    for (const reply of unsayable) expect(await setup(reply).client.isHuman('Q1')).toBeNull();
  });

  it('never builds a request from text that is not an item id', async () => {
    const { client, urls } = setup(() => json({ claims: { P31: [claim('Q5')] } }));
    for (const text of ['Q1&action=wbeditentity', '../x', '']) expect(await client.isHuman(text)).toBeNull();
    expect(urls).toHaveLength(0);
  });
});
