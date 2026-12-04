import { randomInt, randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { META_SEPARATOR, StreamEventSchema, type StreamEvent } from '@you-are/shared';
import { handleWikipediaRequest } from '../../../../scripts/mock-wikipedia.mjs';
import { loadEnv } from '../../src/env';
import { buildServer } from '../../src/server';

export const ORIGIN = 'http://localhost:3000';

/** Wikipedia served from the shared fixtures; tests never reach the network. */
const wikipediaFetch: typeof fetch = async (input) => {
  const url = input instanceof Request ? input.url : String(input);
  const { status, body } = handleWikipediaRequest(url);
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
};

/** Real time plus an offset that tests move, e.g. past a rate-limit window or a lock expiry. */
export function testClock(startAt?: Date) {
  let offsetMs = startAt ? startAt.getTime() - Date.now() : 0;
  return {
    now: () => new Date(Date.now() + offsetMs),
    advance: (ms: number) => {
      offsetMs += ms;
    },
  };
}

export async function startApp(
  databaseUrl: string,
  { env = {}, now }: { env?: Record<string, string>; now?: () => Date } = {},
): Promise<FastifyInstance> {
  const app = buildServer(
    loadEnv({
      DATABASE_URL: databaseUrl,
      APP_ORIGIN: ORIGIN,
      WIKI_USER_AGENT: 'you-are-tests/0.1',
      WIKI_BASE_URL_OVERRIDE: 'http://wikipedia.test',
      LLM_PROVIDER: 'mock',
      LLM_DAILY_CAP: '1000',
      MOCK_LLM_DELAY_MS: '0',
      LOG_LEVEL: 'silent',
      ...env,
    }),
    { fetch: wikipediaFetch, ...(now ? { now } : {}) },
  );
  await app.ready();
  return app;
}

export function parseSse(payload: string): StreamEvent[] {
  return payload
    .split('\n\n')
    .filter((frame) => frame.trim())
    .map((frame) => {
      const event = /^event: (.+)$/m.exec(frame)?.[1];
      const data = /^data: (.+)$/m.exec(frame)?.[1];
      return StreamEventSchema.parse({ event, data: JSON.parse(data ?? 'null') });
    });
}

/** The story text of a stream, checking on the way that the separator never reached the client. */
export function narrativeOf(events: StreamEvent[]): string {
  const text = events.flatMap((event) => (event.event === 'delta' ? [event.data.text] : [])).join('');
  // Mock stories never contain '<<<', so any part of the separator here is a leak.
  if (text.includes(META_SEPARATOR) || text.includes('<<<')) throw new Error(`separator leaked: ${text}`);
  return text;
}

export const lastEvent = (events: StreamEvent[]) => events.at(-1);

type Reply = { status: number; headers: Record<string, unknown>; body: unknown; events: StreamEvent[] };

/** One browser: its own cookie and client IP. */
export class Client {
  private cookie: string | null = null;
  readonly email = `user-${randomUUID()}@example.com`;

  constructor(
    private readonly app: FastifyInstance,
    readonly ip = `10.${randomInt(256)}.${randomInt(256)}.${randomInt(1, 255)}`,
  ) {}

  async request(method: 'GET' | 'POST', url: string, payload?: unknown): Promise<Reply> {
    const response = await this.app.inject({
      method,
      url,
      remoteAddress: this.ip,
      headers: {
        origin: ORIGIN,
        ...(payload === undefined ? {} : { 'content-type': 'application/json' }),
        ...(this.cookie ? { cookie: this.cookie } : {}),
      },
      ...(payload === undefined ? {} : { payload: JSON.stringify(payload) }),
    });
    const setCookie = response.cookies.find((cookie) => cookie.name === 'sid');
    if (setCookie) this.cookie = `sid=${setCookie.value}`;
    const isStream = String(response.headers['content-type']).startsWith('text/event-stream');
    return {
      status: response.statusCode,
      headers: response.headers,
      body: isStream || !response.body ? null : response.json(),
      events: isStream ? parseSse(response.body) : [],
    };
  }

  cookieHeader = () => this.cookie ?? '';
  get = (url: string) => this.request('GET', url);
  post = (url: string, payload: unknown = {}) => this.request('POST', url, payload);

  async register() {
    const reply = await this.post('/api/auth/register', { email: this.email, password: 'long-enough-password' });
    if (reply.status !== 200) throw new Error(`register failed: ${reply.status} ${JSON.stringify(reply.body)}`);
    return this;
  }
}

type StoryStart = { storyId: string; events: StreamEvent[]; turningPoints: { id: string; title: string }[] };

/** Search, pick the first candidate, load its turning points and start a story on the first one. */
export async function startStory(
  client: Client,
  { q, lang, mode }: { q: string; lang: 'en' | 'uk' | 'pt'; mode: 'realistic' | 'endless' },
): Promise<StoryStart> {
  const search = await client.get(`/api/leaders/search?q=${encodeURIComponent(q)}&lang=${lang}`);
  const [candidate] = (search.body as { candidates: { wikiLang: string; pageId: number }[] }).candidates;
  if (!candidate) throw new Error(`no candidate for ${q}`);
  const points = await client.post(`/api/leaders/${candidate.wikiLang}/${candidate.pageId}/turning-points`, { lang });
  if (points.status !== 200) throw new Error(`turning points: ${points.status} ${JSON.stringify(points.body)}`);
  const { turningPoints } = points.body as { turningPoints: { id: string; title: string }[] };
  const created = await client.post('/api/stories', {
    lang,
    wikiLang: candidate.wikiLang,
    pageId: candidate.pageId,
    turningPointId: turningPoints[0]?.id,
    mode,
  });
  const start = created.events[0];
  if (start?.event !== 'start') throw new Error(`create: ${created.status} ${JSON.stringify(created.body)}`);
  return { storyId: start.data.storyId, events: created.events, turningPoints };
}
