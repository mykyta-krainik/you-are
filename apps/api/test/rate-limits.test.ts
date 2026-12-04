import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { StoryResponse } from '@you-are/shared';
import { Client, lastEvent, startApp, startStory, testClock } from './support/app';
import { createTestDatabase } from './support/database';

/** 01:00 UTC tomorrow, so a run of day-window tests never crosses midnight. */
function earlyTomorrowUtc(): Date {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + 1);
  date.setUTCHours(1, 0, 0, 0);
  return date;
}

const MINUTE = 61_000;
let db: Awaited<ReturnType<typeof createTestDatabase>>;
let app: FastifyInstance;
const clock = testClock(earlyTomorrowUtc());

beforeAll(async () => {
  db = await createTestDatabase();
  app = await startApp(db.url, { now: clock.now });
});

afterAll(async () => {
  await app.close();
  await db.drop();
});

function expectRateLimited(reply: { status: number; headers: Record<string, unknown>; body: unknown }, maxSeconds: number) {
  expect(reply.status).toBe(429);
  expect(reply.body).toMatchObject({ code: 'rate_limited' });
  const retryAfter = Number(reply.headers['retry-after']);
  expect(retryAfter).toBeGreaterThanOrEqual(1);
  expect(retryAfter).toBeLessThanOrEqual(maxSeconds);
  return retryAfter;
}

describe('auth limits', () => {
  it('allows 5 register or login attempts per IP per minute', async () => {
    const ip = '203.0.113.7';
    for (let i = 0; i < 5; i += 1) await new Client(app, ip).register();
    const blocked = await new Client(app, ip).post('/api/auth/register', {
      email: 'one-more@example.com',
      password: 'long-enough-password',
    });
    expectRateLimited(blocked, 60);
    const login = await new Client(app, ip).post('/api/auth/login', {
      email: 'one-more@example.com',
      password: 'long-enough-password',
    });
    expect(login.status).toBe(429);

    expect((await new Client(app, '203.0.113.8').post('/api/auth/login', { email: 'x@example.com', password: 'p' })).status).toBe(401);
    clock.advance(MINUTE);
    await new Client(app, ip).register();
  });

  it('allows 10 logins per email per hour, from any IP', async () => {
    const owner = await new Client(app).register();
    const credentials = { email: owner.email, password: 'long-enough-password' };
    for (let i = 0; i < 10; i += 1) expect((await new Client(app).post('/api/auth/login', credentials)).status).toBe(200);
    expectRateLimited(await new Client(app).post('/api/auth/login', credentials), 3600);
  });
});

describe('search limits', () => {
  it('allows 20 Wikipedia searches per user per minute', async () => {
    const client = await new Client(app).register();
    for (let i = 0; i < 20; i += 1) expect((await client.get('/api/leaders/search?q=Marta&lang=en')).status).toBe(200);
    expectRateLimited(await client.get('/api/leaders/search?q=Marta&lang=en'), 60);
  });
});

describe('LLM limits', () => {
  it('counts every provider request, repairs included, at 5 per user per minute', async () => {
    clock.advance(MINUTE);
    const client = await new Client(app).register();
    // turning points (1) and the opening (2)
    const { storyId } = await startStory(client, { q: 'Rui Almeida', lang: 'pt', mode: 'realistic' });
    // the story turn (3) and its repair call (4)
    const repaired = await client.post(`/api/stories/${storyId}/decisions`, { round: 0, decision: 'Go [mock:bad-meta]' });
    expect(lastEvent(repaired.events)?.event).toBe('done');
    // (5)
    expect(lastEvent((await client.post(`/api/stories/${storyId}/decisions`, { round: 1, decision: 'Hold' })).events)?.event).toBe('done');

    const blocked = await client.post(`/api/stories/${storyId}/decisions`, { round: 2, decision: 'Expand' });
    expectRateLimited(blocked, 60);
    const { turns } = (await client.get(`/api/stories/${storyId}`)).body as StoryResponse;
    expect(turns).toHaveLength(3);
    expect(turns[2]?.decision).toBeNull();

    clock.advance(MINUTE);
    const later = await client.post(`/api/stories/${storyId}/decisions`, { round: 2, decision: 'Expand' });
    expect(lastEvent(later.events)?.event).toBe('done');
  });

  it('allows 20 provider requests per user per UTC day', async () => {
    clock.advance(MINUTE);
    const client = await new Client(app).register();
    // Turning points for this article are cached by now, so the opening is the first request.
    const { storyId } = await startStory(client, { q: 'Rui Almeida', lang: 'pt', mode: 'endless' });
    for (let round = 0; round < 19; round += 1) {
      clock.advance(MINUTE);
      const reply = await client.post(`/api/stories/${storyId}/decisions`, { round, decision: `Step ${round}` });
      expect(reply.status, `round ${round}`).toBe(200);
    }
    clock.advance(MINUTE);
    const blocked = await client.post(`/api/stories/${storyId}/decisions`, { round: 19, decision: 'One more' });
    expect(expectRateLimited(blocked, 24 * 3600)).toBeGreaterThan(60);
  });
});

describe('provider daily cap', () => {
  let capDb: Awaited<ReturnType<typeof createTestDatabase>>;
  let capped: FastifyInstance;

  beforeAll(async () => {
    capDb = await createTestDatabase();
    capped = await startApp(capDb.url, { now: clock.now, env: { LLM_DAILY_CAP: '3' } });
  });

  afterAll(async () => {
    await capped.close();
    await capDb.drop();
  });

  it('stops every user once the app reaches LLM_DAILY_CAP, until the next UTC day', async () => {
    const first = await new Client(capped).register();
    const { storyId } = await startStory(first, { q: 'Marta Kovalenko', lang: 'en', mode: 'realistic' });
    expect(lastEvent((await first.post(`/api/stories/${storyId}/decisions`, { round: 0, decision: 'Go' })).events)?.event).toBe('done');

    const second = await new Client(capped).register();
    const blocked = await second.post('/api/stories', {
      lang: 'en',
      wikiLang: 'en',
      pageId: 1001,
      turningPointId: 'tp1',
      mode: 'endless',
    });
    expect(expectRateLimited(blocked, 24 * 3600)).toBeGreaterThan(3600);
    expect((await second.get('/api/stories')).body).toEqual({ stories: [] });
  });
});
