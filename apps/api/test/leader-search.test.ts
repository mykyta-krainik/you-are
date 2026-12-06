import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { LeaderSearchResponseSchema, type LeaderSearchResponse } from '@you-are/shared';
import { Client, startApp } from './support/app';
import { createTestDatabase } from './support/database';

let db: Awaited<ReturnType<typeof createTestDatabase>>;
let app: FastifyInstance;

beforeAll(async () => {
  db = await createTestDatabase();
  app = await startApp(db.url);
});

afterAll(async () => {
  await app.close();
  await db.drop();
});

async function search(q: string, lang = 'en'): Promise<LeaderSearchResponse> {
  const client = await new Client(app).register();
  const reply = await client.get(`/api/leaders/search?q=${encodeURIComponent(q)}&lang=${lang}`);
  expect(reply.status, JSON.stringify(reply.body)).toBe(200);
  return LeaderSearchResponseSchema.parse(reply.body);
}

describe('leader search', () => {
  it('names the one page whose title is the query, so the client can take it without asking', async () => {
    const result = await search('marta KOVALENKO');
    expect(result.exactPageId).toBe(1001);
    // The disambiguation page also contains the name, and is not listed.
    expect(result.candidates.map((candidate) => candidate.pageId)).toEqual([1001]);
  });

  it('leaves the choice to the user when several people match and none has exactly that title', async () => {
    const result = await search('Kovalenko');
    expect(result.exactPageId).toBeNull();
    expect(result.candidates.map((candidate) => candidate.title).sort()).toEqual(['Ivan Kovalenko', 'Marta Kovalenko']);
  });

  it('does not take an exact title that is not a person, and does not list it', async () => {
    const result = await search('broom');
    // "Broom" is the cleaning tool: exactly the query, and not a human.
    expect(result.exactPageId).toBeNull();
    expect(result.candidates.map((candidate) => candidate.title)).toEqual(['Sam Broom']);
  });

  it('shows the list, not a pick, for a person whose article has no Wikidata item to confirm it', async () => {
    const result = await search('Noor Haddad');
    expect(result.exactPageId).toBeNull();
    expect(result.candidates.map((candidate) => candidate.title)).toEqual(['Noor Haddad']);
  });

  it('never lists a disambiguation page, even when its title is exactly the query', async () => {
    const result = await search('Kovalenko');
    expect(result.candidates.map((candidate) => candidate.pageId)).not.toContain(1004);
  });

  it('gives each candidate a description and a thumbnail from Wikipedia', async () => {
    const [marta] = (await search('Marta Kovalenko')).candidates;
    expect(marta).toMatchObject({
      wikiLang: 'en',
      title: 'Marta Kovalenko',
      description: 'Ukrainian-born business executive (born 1971)',
      thumbnail: { url: 'http://wikipedia.test/thumb/1001.svg', width: 120, height: 150 },
      url: 'https://en.wikipedia.org/?curid=1001',
    });
  });

  it('has a null thumbnail for an article with no lead image', async () => {
    const result = await search('Elena Voss');
    expect(result.exactPageId).toBe(1002);
    expect(result.candidates[0]).toMatchObject({ pageId: 1002, thumbnail: null });
  });

  it('applies the exact-title rule to the English fallback too', async () => {
    const result = await search('Elena Voss', 'uk');
    expect(result.candidates[0]).toMatchObject({ wikiLang: 'en', pageId: 1002 });
    expect(result.exactPageId).toBe(1002);
  });

  it('matches a title across accents and case in other editions', async () => {
    expect((await search('марта коваленко', 'uk')).exactPageId).toBe(2001);
  });

  it('returns no candidates and no exact page when nothing matches', async () => {
    expect(await search('Nobody Atall')).toEqual({ candidates: [], exactPageId: null });
  });
});
