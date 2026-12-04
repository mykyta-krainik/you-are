import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { StoryListResponse, StoryResponse } from '@you-are/shared';
import { Client, lastEvent, narrativeOf, ORIGIN, parseSse, startApp, startStory, testClock } from './support/app';
import { createTestDatabase } from './support/database';

let db: Awaited<ReturnType<typeof createTestDatabase>>;
let app: FastifyInstance;
/** Same database, but the mock pauses 20 ms per chunk, so a stream is still running a moment later. */
let slowApp: FastifyInstance;
const clock = testClock();

beforeAll(async () => {
  db = await createTestDatabase();
  app = await startApp(db.url, { now: clock.now });
  slowApp = await startApp(db.url, { now: clock.now, env: { MOCK_LLM_DELAY_MS: '20' } });
});

afterAll(async () => {
  await app.close();
  // The deliberately hung generation never ends its response, so drop its socket first.
  slowApp.server.closeAllConnections();
  await slowApp.close();
  await db.drop();
});

const turnsOf = async (client: Client, storyId: string) =>
  ((await client.get(`/api/stories/${storyId}`)).body as StoryResponse).turns;

async function waitFor<T>(read: () => Promise<T>, ready: (value: T) => boolean, timeoutMs = 10_000): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const value = await read();
    if (ready(value) || Date.now() > deadline) return value;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
}

describe('ownership', () => {
  it("hides one user's story from another", async () => {
    const owner = await new Client(app).register();
    const { storyId } = await startStory(owner, { q: 'Marta Kovalenko', lang: 'en', mode: 'realistic' });
    const other = await new Client(app).register();

    expect((await other.get(`/api/stories/${storyId}`)).status).toBe(404);
    expect((await other.post(`/api/stories/${storyId}/decisions`, { round: 0, decision: 'Mine now' })).status).toBe(404);
    expect((await other.post(`/api/stories/${storyId}/retry`, { round: 0 })).status).toBe(404);
    expect(((await other.get('/api/stories')).body as StoryListResponse).stories).toEqual([]);

    expect((await owner.get(`/api/stories/${storyId}`)).status).toBe(200);
    expect(await turnsOf(owner, storyId)).toHaveLength(1);
    expect((await owner.get('/api/stories')).body).toMatchObject({
      stories: [{ id: storyId, mode: 'realistic', decisionCount: 0, leaderName: 'Marta Kovalenko' }],
    });
  });

  it('requires a session', async () => {
    const reply = await app.inject({ method: 'GET', url: '/api/stories' });
    expect(reply.statusCode).toBe(401);
  });
});

describe('rounds', () => {
  it('answers a duplicate or stale decision with 409 wrong_round', async () => {
    const client = await new Client(app).register();
    const { storyId } = await startStory(client, { q: 'Marta Kovalenko', lang: 'en', mode: 'realistic' });
    const first = await client.post(`/api/stories/${storyId}/decisions`, { round: 0, decision: 'Hire a CFO' });
    expect(lastEvent(first.events)?.event).toBe('done');

    const duplicate = await client.post(`/api/stories/${storyId}/decisions`, { round: 0, decision: 'Hire a CFO' });
    expect(duplicate.status).toBe(409);
    expect(duplicate.body).toMatchObject({ code: 'wrong_round' });
    const ahead = await client.post(`/api/stories/${storyId}/decisions`, { round: 5, decision: 'Skip ahead' });
    expect(ahead.status).toBe(409);
    expect(await turnsOf(client, storyId)).toHaveLength(2);
  });

  it('answers a second generation while one is running with 409 generation_in_progress', async () => {
    const client = await new Client(slowApp).register();
    const { storyId } = await startStory(client, { q: 'Marta Kovalenko', lang: 'en', mode: 'endless' });
    const slow = client.post(`/api/stories/${storyId}/decisions`, { round: 0, decision: 'Wait for it' });
    await waitFor(() => turnsOf(client, storyId), (turns) => turns.length === 2);

    const meanwhile = await client.post(`/api/stories/${storyId}/decisions`, { round: 1, decision: 'Too soon' });
    expect(meanwhile.status).toBe(409);
    expect(meanwhile.body).toMatchObject({ code: 'generation_in_progress' });
    const retry = await client.post(`/api/stories/${storyId}/retry`, { round: 1 });
    expect(retry.status).toBe(409);
    expect(retry.body).toMatchObject({ code: 'generation_in_progress' });
    expect(lastEvent((await slow).events)?.event).toBe('done');
  });
});

describe('failures', () => {
  it('marks a failed turn, keeps the decision, and lets the user retry it', async () => {
    const client = await new Client(app).register();
    const { storyId } = await startStory(client, { q: 'Marta Kovalenko', lang: 'en', mode: 'realistic' });
    const decision = `Merge with a rival [mock:fail-once] ${randomUUID()}`;
    const failed = await client.post(`/api/stories/${storyId}/decisions`, { round: 0, decision });
    expect(failed.status).toBe(200);
    expect(lastEvent(failed.events)).toMatchObject({ event: 'error', data: { code: 'upstream_failed', retryable: true } });

    const afterFailure = await turnsOf(client, storyId);
    expect(afterFailure.map((turn) => turn.status)).toEqual(['done', 'failed']);
    expect(afterFailure[0]?.decision).toBe(decision);
    const blocked = await client.post(`/api/stories/${storyId}/decisions`, { round: 1, decision: 'Move on' });
    expect(blocked.status).toBe(409);

    const retried = await client.post(`/api/stories/${storyId}/retry`, { round: 1 });
    expect(retried.events[0]).toMatchObject({ event: 'start', data: { storyId, round: 1 } });
    expect(narrativeOf(retried.events)).toContain('Merge with a rival');
    expect(lastEvent(retried.events)).toMatchObject({ event: 'done', data: { status: 'active' } });
    expect((await turnsOf(client, storyId)).map((turn) => turn.status)).toEqual(['done', 'done']);

    const nothingToRetry = await client.post(`/api/stories/${storyId}/retry`, { round: 1 });
    expect(nothingToRetry.status).toBe(409);
    expect(nothingToRetry.body).toMatchObject({ code: 'wrong_round' });
  });

  it('repairs invalid metadata with one extra call', async () => {
    const client = await new Client(app).register();
    const { storyId } = await startStory(client, { q: 'Marta Kovalenko', lang: 'en', mode: 'realistic' });
    const reply = await client.post(`/api/stories/${storyId}/decisions`, { round: 0, decision: 'Go [mock:bad-meta]' });
    expect(lastEvent(reply.events)).toMatchObject({ event: 'done', data: { status: 'active' } });
    narrativeOf(reply.events);
  });

  it('fails the turn when the repair is invalid too', async () => {
    const client = await new Client(app).register();
    const { storyId } = await startStory(client, { q: 'Marta Kovalenko', lang: 'en', mode: 'realistic' });
    const reply = await client.post(`/api/stories/${storyId}/decisions`, { round: 0, decision: 'Go [mock:unrepairable]' });
    expect(lastEvent(reply.events)).toMatchObject({ event: 'error', data: { code: 'upstream_failed' } });
    expect((await turnsOf(client, storyId)).at(-1)?.status).toBe('failed');
  });
});

describe('over real HTTP', () => {
  let base: string;

  beforeAll(async () => {
    base = await slowApp.listen({ port: 0, host: '127.0.0.1' });
  });

  /** Posts and reads the SSE body until `stopAfter` deltas, then drops the connection. */
  async function postAndDisconnect(client: Client, path: string, body: unknown, stopAfter = 1) {
    const controller = new AbortController();
    const response = await fetch(`${base}${path}`, {
      method: 'POST',
      headers: { origin: ORIGIN, 'content-type': 'application/json', cookie: client.cookieHeader() },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const reader = response.body!.getReader();
    const decoder = new TextDecoder();
    let text = '';
    while (parseSse(text).filter((event) => event.event === 'delta').length < stopAfter) {
      const { value, done } = await reader.read();
      if (done) break;
      text += decoder.decode(value, { stream: true });
    }
    controller.abort();
    return parseSse(text);
  }

  it('finishes and saves the turn after the client disconnects mid-stream', async () => {
    const client = await new Client(slowApp).register();
    const { storyId } = await startStory(client, { q: 'Marta Kovalenko', lang: 'en', mode: 'realistic' });
    const seen = await postAndDisconnect(client, `/api/stories/${storyId}/decisions`, {
      round: 0,
      decision: 'Open an office in Warsaw',
    });
    expect(seen.some((event) => event.event === 'done')).toBe(false);
    expect((await turnsOf(client, storyId))[1]?.status).toBe('generating');

    const turns = await waitFor(() => turnsOf(client, storyId), (all) => all[1]?.status === 'done');
    expect(turns[1]).toMatchObject({ status: 'done', round: 1 });
    expect(turns[1]?.narrative).toContain('Open an office in Warsaw');
  });

  it('retries a turn left generating once the lock has expired', async () => {
    const client = await new Client(slowApp).register();
    const { storyId } = await startStory(client, { q: 'Marta Kovalenko', lang: 'en', mode: 'realistic' });
    const decision = `Wait for the bank [mock:hang] ${randomUUID()}`;
    await postAndDisconnect(client, `/api/stories/${storyId}/decisions`, { round: 0, decision });
    expect((await turnsOf(client, storyId)).at(-1)?.status).toBe('generating');

    const tooEarly = await client.post(`/api/stories/${storyId}/retry`, { round: 1 });
    expect(tooEarly.status).toBe(409);
    expect(tooEarly.body).toMatchObject({ code: 'generation_in_progress' });

    clock.advance(91_000);
    const retried = await client.post(`/api/stories/${storyId}/retry`, { round: 1 });
    expect(lastEvent(retried.events)).toMatchObject({ event: 'done', data: { status: 'active' } });
    const turns = await turnsOf(client, storyId);
    expect(turns.map((turn) => turn.status)).toEqual(['done', 'done']);
    expect(turns[0]?.decision).toBe(decision);
  });
});
