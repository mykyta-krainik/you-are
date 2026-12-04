import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { StoryResponse, StreamEvent, TurningPointsResponse } from '@you-are/shared';
import { Client, lastEvent, narrativeOf, startApp, startStory, testClock } from './support/app';
import { createTestDatabase } from './support/database';

let db: Awaited<ReturnType<typeof createTestDatabase>>;
let app: FastifyInstance;
const clock = testClock();

beforeAll(async () => {
  db = await createTestDatabase();
  app = await startApp(db.url, { now: clock.now });
});

afterAll(async () => {
  await app.close();
  await db.drop();
});

const MINUTE = 61_000;

/** Answers `round` and returns the streamed events of round + 1, stepping past the per-minute LLM limit. */
async function decide(client: Client, storyId: string, round: number, decision: string): Promise<StreamEvent[]> {
  clock.advance(MINUTE);
  const reply = await client.post(`/api/stories/${storyId}/decisions`, { round, decision });
  expect(reply.status, JSON.stringify(reply.body)).toBe(200);
  return reply.events;
}

describe('realistic stories', () => {
  it('play to a win after 10 decisions, and then accept no more', async () => {
    const client = await new Client(app).register();
    const { storyId, events } = await startStory(client, { q: 'Marta Kovalenko', lang: 'en', mode: 'realistic' });
    expect(events.map((e) => e.event).filter((name, i, all) => all.indexOf(name) === i)).toEqual(['start', 'delta', 'done']);
    expect(narrativeOf(events)).toContain('Marta Kovalenko');
    expect(lastEvent(events)).toEqual({
      event: 'done',
      data: { scores: { cash: 50, morale: 50, reputation: 50 }, scoreDeltas: null, status: 'active' },
    });

    let done: StreamEvent | undefined;
    for (let round = 0; round < 10; round += 1) {
      const turn = await decide(client, storyId, round, `Decision ${round}: expand carefully`);
      narrativeOf(turn);
      done = lastEvent(turn);
      expect(done?.event).toBe('done');
      if (round < 9) expect(done).toMatchObject({ data: { status: 'active' } });
    }
    expect(done).toMatchObject({ event: 'done', data: { status: 'won' } });

    const { body } = await client.get(`/api/stories/${storyId}`);
    const story = body as StoryResponse;
    expect(story.story).toMatchObject({ status: 'won', mode: 'realistic' });
    expect(story.turns).toHaveLength(11);
    expect(story.turns.every((turn) => turn.status === 'done')).toBe(true);
    expect(story.turns.slice(0, 10).every((turn) => turn.decision !== null)).toBe(true);
    expect(story.turns[10]?.decision).toBeNull();
    // The final round closes the story with no new dilemma.
    expect(story.turns[10]?.narrative?.trim().endsWith('?')).toBe(false);

    clock.advance(MINUTE);
    const after = await client.post(`/api/stories/${storyId}/decisions`, { round: 10, decision: 'One more' });
    expect(after.status).toBe(409);
    expect(after.body).toMatchObject({ code: 'wrong_round' });
  });

  it('lose when a score drops to 10, with each change capped at 20', async () => {
    const client = await new Client(app).register();
    const { storyId } = await startStory(client, { q: 'Marta Kovalenko', lang: 'en', mode: 'realistic' });

    const first = lastEvent(await decide(client, storyId, 0, 'Sell the trucks [mock:lose]'));
    expect(first).toEqual({
      event: 'done',
      data: {
        scores: { cash: 30, morale: 40, reputation: 55 },
        scoreDeltas: { cash: -20, morale: -10, reputation: 5 },
        status: 'active',
      },
    });
    const second = lastEvent(await decide(client, storyId, 1, 'Sell the warehouse [mock:lose]'));
    expect(second).toMatchObject({ event: 'done', data: { scores: { cash: 10 }, status: 'lost' } });

    const { body } = await client.get(`/api/stories/${storyId}`);
    expect((body as StoryResponse).story).toMatchObject({ status: 'lost', scores: { cash: 10 } });
  });
});

describe('endless stories', () => {
  it('have no scorecard and keep going past round 10', async () => {
    const client = await new Client(app).register();
    const { storyId, events } = await startStory(client, { q: 'Marta Kovalenko', lang: 'en', mode: 'endless' });
    expect(lastEvent(events)).toEqual({ event: 'done', data: { scores: null, scoreDeltas: null, status: 'active' } });

    for (let round = 0; round < 12; round += 1) {
      const turn = await decide(client, storyId, round, `Endless decision ${round} [mock:lose]`);
      expect(lastEvent(turn)).toEqual({ event: 'done', data: { scores: null, scoreDeltas: null, status: 'active' } });
    }
    const { body } = await client.get(`/api/stories/${storyId}`);
    const story = body as StoryResponse;
    expect(story.story).toMatchObject({ mode: 'endless', status: 'active', scores: null });
    expect(story.turns).toHaveLength(13);
    expect(story.turns.every((turn) => turn.scoreDeltas === null)).toBe(true);
  });
});

describe('story languages', () => {
  it('writes a Ukrainian story from the English article when the Ukrainian one is short', async () => {
    const client = await new Client(app).register();
    const search = await client.get(`/api/leaders/search?q=${encodeURIComponent('Коваленко')}&lang=uk`);
    expect(search.body).toMatchObject({ candidates: [{ wikiLang: 'uk', pageId: 2001 }] });

    const points = await client.post('/api/leaders/uk/2001/turning-points', { lang: 'uk' });
    const response = points.body as TurningPointsResponse;
    expect(response.leaderName).toBe('Марта Коваленко');
    expect(response.source).toMatchObject({ wikiLang: 'en', pageId: 1001, title: 'Marta Kovalenko' });
    expect(response.turningPoints.length).toBeGreaterThanOrEqual(2);
    expect(response.turningPoints[0]?.title).toMatch(/[а-яіїєґ]/i);
    // Evidence stays in the source article's language.
    expect(response.turningPoints[0]?.evidence).toMatch(/^[\x20-\x7e]+$/);

    const { storyId, events } = await startStory(client, { q: 'Коваленко', lang: 'uk', mode: 'realistic' });
    expect(narrativeOf(events)).toMatch(/[а-яіїєґ]{4,}/i);
    const { body } = await client.get(`/api/stories/${storyId}`);
    expect((body as StoryResponse).story).toMatchObject({ lang: 'uk', wikiLang: 'en', pageId: 1001 });

    const next = await decide(client, storyId, 0, 'Підписати контракт');
    expect(narrativeOf(next)).toMatch(/[а-яіїєґ]{4,}/i);
  });

  it('writes a Portuguese story from the Portuguese article', async () => {
    const client = await new Client(app).register();
    const { storyId, events } = await startStory(client, { q: 'Rui Almeida', lang: 'pt', mode: 'realistic' });
    expect(narrativeOf(events)).toMatch(/\b(você|empresa|não)\b/i);
    const { body } = await client.get(`/api/stories/${storyId}`);
    expect((body as StoryResponse).story).toMatchObject({ lang: 'pt', wikiLang: 'pt', pageId: 3001 });
  });

  it('searches English when the chosen edition has no match', async () => {
    const client = await new Client(app).register();
    const search = await client.get('/api/leaders/search?q=Elena%20Voss&lang=uk');
    expect(search.body).toMatchObject({ candidates: [{ wikiLang: 'en', pageId: 1002, title: 'Elena Voss' }] });
  });

  it.each([
    ['search', 'GET', '/api/leaders/search?q=Marta&lang=de', undefined],
    ['turning points path', 'POST', '/api/leaders/de/1001/turning-points', { lang: 'en' }],
    ['turning points body', 'POST', '/api/leaders/en/1001/turning-points', { lang: 'fr' }],
    ['story', 'POST', '/api/stories', { lang: 'es', wikiLang: 'en', pageId: 1001, turningPointId: 'tp1', mode: 'realistic' }],
  ] as const)('rejects a language outside en, uk, pt in the %s', async (_label, method, url, payload) => {
    const client = await new Client(app).register();
    const reply = await client.request(method, url, payload);
    expect(reply.status).toBe(400);
    expect(reply.body).toMatchObject({ code: 'invalid_input' });
  });
});

describe('turning points', () => {
  it('refuses a person who is not a business leader', async () => {
    const client = await new Client(app).register();
    const reply = await client.post('/api/leaders/en/1002/turning-points', { lang: 'en' });
    expect(reply.status).toBe(422);
    expect(reply.body).toMatchObject({ code: 'not_a_business_leader' });
  });

  it('are cached per article and language, so the ids stay stable', async () => {
    const client = await new Client(app).register();
    const first = await client.post('/api/leaders/en/1001/turning-points', { lang: 'en' });
    const second = await client.post('/api/leaders/en/1001/turning-points', { lang: 'en' });
    expect(second.body).toEqual(first.body);
    const ids = (first.body as TurningPointsResponse).turningPoints.map((point) => point.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('404s for an unknown article', async () => {
    const client = await new Client(app).register();
    const reply = await client.post('/api/leaders/en/999999/turning-points', { lang: 'en' });
    expect(reply.status).toBe(404);
  });
});
