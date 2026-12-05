import { encodeSseEvent, SCORING, StoryIdSchema, TurnIdSchema, type StoryId, type StreamEvent } from '@you-are/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/shared/api';
import { decide, forgetStories, getSession, loadStory, startStory } from './session-store';

const AT = '2026-01-01T00:00:00.000Z';
const TURN_ID = TurnIdSchema.parse('7a2b3c4d-5e6f-4a8b-9c0d-1e2f3a4b5c6d');
const start = { cash: SCORING.start, morale: SCORING.start, reputation: SCORING.start };

function storyJson(id: string, turns: unknown[]) {
  return {
    story: {
      id,
      lang: 'en',
      wikiLang: 'en',
      pageId: 42,
      leaderName: 'Tim Cook',
      turningPoint: { id: 'tp1', year: 2011, title: 'CEO', description: 'Takes over.', evidence: 'Cook became CEO' },
      mode: 'realistic',
      status: 'active',
      scores: start,
      createdAt: AT,
      updatedAt: AT,
    },
    turns,
  };
}

const doneTurn = { id: TURN_ID, round: 0, status: 'done', decision: null, narrative: 'Opening.', scoreDeltas: null, createdAt: AT };

function sse(events: StreamEvent[]): Response {
  return new Response(events.map(encodeSseEvent).join(''), { headers: { 'content-type': 'text/event-stream' } });
}

/** Routes `fetch` by method and path to canned responses. */
function serve(routes: Record<string, () => Response | Promise<Response>>) {
  vi.stubGlobal('fetch', async (path: string, init?: RequestInit) => {
    const route = routes[`${init?.method ?? 'GET'} ${path}`];
    if (!route) throw new Error(`unexpected ${init?.method} ${path}`);
    return route();
  });
}

async function settled(id: StoryId) {
  await vi.waitFor(() => expect(getSession(id)?.stream.phase).not.toBe('streaming'));
  return getSession(id);
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('story session store', () => {
  it('fails the turn when the decision stream closes before done', async () => {
    const id = StoryIdSchema.parse('11111111-1111-4111-8111-111111111111');
    serve({
      [`GET /api/stories/${id}`]: () => Response.json(storyJson(id, [doneTurn])),
      [`POST /api/stories/${id}/decisions`]: () =>
        sse([
          { event: 'start', data: { storyId: id, turnId: TURN_ID, round: 1 } },
          { event: 'delta', data: { text: 'Half a' } },
        ]),
    });
    await loadStory(id);
    await decide(id, 0, 'Cut costs');

    const session = await settled(id);
    expect(session?.turns[0]?.decision).toBe('Cut costs');
    expect(session?.stream).toMatchObject({ phase: 'failed', round: 1, failure: { retryable: true } });
  });

  it('rejects a rate-limited decision with the wait and leaves the story as it was', async () => {
    const id = StoryIdSchema.parse('22222222-2222-4222-8222-222222222222');
    serve({
      [`GET /api/stories/${id}`]: () => Response.json(storyJson(id, [doneTurn])),
      [`POST /api/stories/${id}/decisions`]: () =>
        Response.json({ code: 'rate_limited', message: 'slow down' }, { status: 429, headers: { 'retry-after': '42' } }),
    });
    await loadStory(id);
    const before = getSession(id);

    const error = await decide(id, 0, 'Cut costs').catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ code: 'rate_limited', retryAfterSeconds: 42 });
    expect(getSession(id)).toBe(before);
  });

  it('forgets a story the server no longer shows to this account', async () => {
    const id = StoryIdSchema.parse('44444444-4444-4444-8444-444444444444');
    serve({ [`GET /api/stories/${id}`]: () => Response.json(storyJson(id, [doneTurn])) });
    await loadStory(id);
    expect(getSession(id)).toBeDefined();

    serve({
      [`GET /api/stories/${id}`]: () => Response.json({ code: 'not_found', message: 'Not found' }, { status: 404 }),
    });
    await expect(loadStory(id)).rejects.toMatchObject({ code: 'not_found' });
    expect(getSession(id)).toBeUndefined();
  });

  it('forgets every story when the account changes, including one still loading', async () => {
    const loaded = StoryIdSchema.parse('55555555-5555-4555-8555-555555555555');
    const loading = StoryIdSchema.parse('66666666-6666-4666-8666-666666666666');
    let answer: (response: Response) => void = () => {};
    serve({
      [`GET /api/stories/${loaded}`]: () => Response.json(storyJson(loaded, [doneTurn])),
      [`GET /api/stories/${loading}`]: () => new Promise<Response>((resolve) => (answer = resolve)),
    });
    await loadStory(loaded);
    const late = loadStory(loading);

    forgetStories();
    answer(Response.json(storyJson(loading, [doneTurn])));
    await late;

    expect(getSession(loaded)).toBeUndefined();
    expect(getSession(loading)).toBeUndefined();
  });

  it('starts a story and streams its opening into the session', async () => {
    const id = StoryIdSchema.parse('33333333-3333-4333-8333-333333333333');
    const generating = { ...doneTurn, status: 'generating', narrative: null };
    serve({
      'POST /api/stories': () =>
        sse([
          { event: 'start', data: { storyId: id, turnId: TURN_ID, round: 0 } },
          { event: 'delta', data: { text: 'It is 2011. ' } },
          { event: 'delta', data: { text: 'What now?' } },
          { event: 'done', data: { scores: start, scoreDeltas: null, status: 'active' } },
        ]),
      [`GET /api/stories/${id}`]: () => Response.json(storyJson(id, [generating])),
    });

    const storyId = await startStory({ lang: 'en', wikiLang: 'en', pageId: 42, turningPointId: 'tp1', mode: 'realistic' });
    expect(storyId).toBe(id);
    const session = await settled(id);
    expect(session?.turns).toEqual([{ round: 0, narrative: 'It is 2011. What now?', decision: null, scoreDeltas: null }]);
    expect(session?.stream).toEqual({ phase: 'done', round: 0 });
  });
});
