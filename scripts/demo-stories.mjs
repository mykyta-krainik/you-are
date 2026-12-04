#!/usr/bin/env node
// Plays whole stories against a running api over HTTP and checks the SSE output.
// Meant for the mock LLM provider and the mock Wikipedia (scripts/mock-wikipedia.mjs):
//
//   node scripts/demo-stories.mjs [api-base] [app-origin]   # defaults http://localhost:4100 http://localhost:3000
//
// Scenarios run in parallel, one user each: a realistic win, a realistic loss, 12 endless rounds,
// a Ukrainian story (English article fallback) and a Portuguese one. A 429 is waited out using
// its Retry-After, since one user may make only 5 LLM requests a minute. Exits 1 on any failure,
// including a delta that contains any part of the metadata separator.

const BASE = process.argv[2] ?? 'http://localhost:4100';
const ORIGIN = process.argv[3] ?? 'http://localhost:3000';
const SEPARATOR = '<<<META>>>';

function parseSse(text) {
  return text
    .split('\n\n')
    .filter((frame) => frame.trim())
    .map((frame) => ({
      event: /^event: (.+)$/m.exec(frame)?.[1],
      data: JSON.parse(/^data: (.+)$/m.exec(frame)?.[1] ?? 'null'),
    }));
}

class User {
  constructor(label) {
    this.label = label;
    this.cookie = '';
    this.email = `demo-${label}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`;
  }

  log(...parts) {
    console.log(`[${this.label}]`, ...parts);
  }

  /** One request; waits out a 429 and tries again. Returns {status, json, events, raw}. */
  async call(method, path, body) {
    for (;;) {
      const response = await fetch(`${BASE}${path}`, {
        method,
        headers: {
          origin: ORIGIN,
          cookie: this.cookie,
          ...(body === undefined ? {} : { 'content-type': 'application/json' }),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      const setCookie = response.headers.get('set-cookie');
      if (setCookie) this.cookie = setCookie.split(';')[0];
      const raw = await response.text();
      if (response.status === 429) {
        const wait = Number(response.headers.get('retry-after'));
        this.log(`429 ${raw} -> waiting Retry-After ${wait}s`);
        await new Promise((resolve) => setTimeout(resolve, wait * 1000 + 250));
        continue;
      }
      const isStream = response.headers.get('content-type')?.startsWith('text/event-stream');
      return {
        status: response.status,
        json: !isStream && raw ? JSON.parse(raw) : null,
        events: isStream ? parseSse(raw) : [],
        raw,
      };
    }
  }

  /** Streams one turn and checks it: start first, done last, no separator in any delta. */
  async turn(path, body, { show = false } = {}) {
    const reply = await this.call('POST', path, body);
    if (reply.status !== 200) throw new Error(`${path}: ${reply.status} ${reply.raw}`);
    if (show) console.log(`--- raw SSE (first 6 frames) ---\n${reply.raw.split('\n\n').slice(0, 6).join('\n\n')}\n--- ... ---`);
    const deltas = reply.events.filter((event) => event.event === 'delta').map((event) => event.data.text);
    const text = deltas.join('');
    if (deltas.some((delta) => delta.includes(SEPARATOR)) || text.includes('<<<')) {
      throw new Error(`metadata separator reached the client in ${path}`);
    }
    const [start, last] = [reply.events[0], reply.events.at(-1)];
    if (start?.event !== 'start' || last?.event !== 'done') throw new Error(`${path}: ${JSON.stringify(last)}`);
    return { start: start.data, done: last.data, text, deltaCount: deltas.length };
  }

  async open({ q, lang, mode }) {
    const reg = await this.call('POST', '/api/auth/register', { email: this.email, password: 'demo-password-1' });
    if (reg.status !== 200) throw new Error(`register: ${reg.status} ${reg.raw}`);
    const search = await this.call('GET', `/api/leaders/search?q=${encodeURIComponent(q)}&lang=${lang}`);
    const [candidate] = search.json.candidates;
    const points = await this.call('POST', `/api/leaders/${candidate.wikiLang}/${candidate.pageId}/turning-points`, { lang });
    if (points.status !== 200) throw new Error(`turning points: ${points.status} ${points.raw}`);
    const { leaderName, source, turningPoints } = points.json;
    this.log(`leader "${leaderName}", source ${source.wikiLang}/${source.pageId} "${source.title}"`);
    for (const point of turningPoints) this.log(`  ${point.id} ${point.year} ${point.title}`);
    const opening = await this.turn(
      '/api/stories',
      { lang, wikiLang: candidate.wikiLang, pageId: candidate.pageId, turningPointId: turningPoints[0].id, mode },
      { show: this.label === 'realistic-win' },
    );
    this.log(`round 0 in ${opening.deltaCount} deltas: "${opening.text.slice(0, 110).replace(/\s+/g, ' ')}..."`);
    return opening.start.storyId;
  }

  async decide(storyId, round, decision) {
    const result = await this.turn(`/api/stories/${storyId}/decisions`, { round, decision });
    const { scores, scoreDeltas, status } = result.done;
    this.log(
      `round ${round + 1}: ${status}`,
      scores ? `scores ${JSON.stringify(scores)} deltas ${JSON.stringify(scoreDeltas)}` : 'no scorecard',
      `| "${result.text.slice(-70).replace(/\s+/g, ' ')}"`,
    );
    return result.done;
  }
}

function expect(condition, message) {
  if (!condition) throw new Error(message);
}

const scenarios = {
  async 'realistic-win'(user) {
    const storyId = await user.open({ q: 'Marta Kovalenko', lang: 'en', mode: 'realistic' });
    let done;
    for (let round = 0; round < 10; round += 1) done = await user.decide(storyId, round, `Decision ${round + 1}: grow carefully`);
    expect(done.status === 'won', `expected won, got ${done.status}`);
    const after = await user.call('POST', `/api/stories/${storyId}/decisions`, { round: 10, decision: 'More' });
    user.log(`decision after the win: ${after.status} ${after.raw}`);
    expect(after.status === 409, 'a finished story must refuse decisions');
  },
  async 'realistic-loss'(user) {
    const storyId = await user.open({ q: 'Marta Kovalenko', lang: 'en', mode: 'realistic' });
    await user.decide(storyId, 0, 'Sell every truck at once [mock:lose]');
    const done = await user.decide(storyId, 1, 'Borrow against the warehouses [mock:lose]');
    expect(done.status === 'lost', `expected lost, got ${done.status}`);
  },
  async 'endless-12'(user) {
    const storyId = await user.open({ q: 'Marta Kovalenko', lang: 'en', mode: 'endless' });
    for (let round = 0; round < 12; round += 1) {
      const done = await user.decide(storyId, round, `Endless move ${round + 1}`);
      expect(done.status === 'active' && done.scores === null, 'endless must stay active with no scores');
    }
  },
  async 'uk-fallback'(user) {
    const storyId = await user.open({ q: 'Коваленко', lang: 'uk', mode: 'realistic' });
    await user.decide(storyId, 0, 'Підписати контракт з портом');
    const story = (await user.call('GET', `/api/stories/${storyId}`)).json.story;
    user.log(`story lang ${story.lang}, source ${story.wikiLang}/${story.pageId}, leader "${story.leaderName}"`);
    expect(story.lang === 'uk' && story.wikiLang === 'en', 'uk story should use the English article');
  },
  async 'pt'(user) {
    const storyId = await user.open({ q: 'Rui Almeida', lang: 'pt', mode: 'realistic' });
    await user.decide(storyId, 0, 'Abrir uma fábrica no Porto');
    const story = (await user.call('GET', `/api/stories/${storyId}`)).json.story;
    expect(story.lang === 'pt' && story.wikiLang === 'pt', 'pt story should use the Portuguese article');
  },
};

const results = await Promise.allSettled(
  Object.entries(scenarios).map(async ([label, run]) => {
    await run(new User(label));
    return label;
  }),
);
let failed = false;
for (const [index, result] of results.entries()) {
  const label = Object.keys(scenarios)[index];
  if (result.status === 'fulfilled') console.log(`PASS ${label}`);
  else {
    failed = true;
    console.log(`FAIL ${label}: ${result.reason?.message ?? result.reason}`);
  }
}
process.exit(failed ? 1 : 0);
