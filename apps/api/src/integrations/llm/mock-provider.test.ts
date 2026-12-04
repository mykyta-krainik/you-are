import { describe, expect, it } from 'vitest';
import { META_SEPARATOR } from '@you-are/shared';
import type { TurnContext } from '../../domain/turn-context';
import { createMockProvider, MOCK_MARKERS, mockChunks } from './mock-provider';
import { ProviderError } from './provider';

const mock = createMockProvider({ delayMs: 0 });

function context(overrides: Partial<TurnContext> = {}): TurnContext {
  return {
    lang: 'en',
    leaderName: 'Marta Kovalenko',
    turningPoint: { id: 'tp1', year: 2004, title: 'Expansion', description: 'A choice.', evidence: 'In 2004 she expanded.' },
    facts: 'Facts.',
    mode: 'realistic',
    round: 3,
    scores: { cash: 50, morale: 50, reputation: 50 },
    summary: 'So far.',
    recentTurns: [],
    decision: 'Open a second depot in Lviv',
    isFinalRound: false,
    ...overrides,
  };
}

async function collect(iterable: AsyncIterable<string>): Promise<string[]> {
  const out: string[] = [];
  for await (const chunk of iterable) out.push(chunk);
  return out;
}

async function run(ctx: TurnContext) {
  const chunks = await collect(mock.streamTurn(ctx));
  const text = chunks.join('');
  const [narrative = '', meta] = text.split(`\n${META_SEPARATOR}\n`);
  return { chunks, text, narrative, meta };
}

describe('mock provider: story turns', () => {
  it('streams a narrative ending in a question, the separator and metadata with score deltas', async () => {
    const { text, narrative, meta } = await run(context());
    expect(text.split(META_SEPARATOR)).toHaveLength(2);
    expect(narrative).toContain('Open a second depot in Lviv');
    expect(narrative.trim().endsWith('?')).toBe(true);
    const parsed = JSON.parse(meta ?? '');
    expect(parsed.summary).toEqual(expect.any(String));
    expect(Object.keys(parsed.scoreDeltas).sort()).toEqual(['cash', 'morale', 'reputation']);
  });

  it('asks no score deltas for the opening or in endless mode', async () => {
    const opening = await run(context({ round: 0, decision: null }));
    const endless = await run(context({ mode: 'endless', scores: null }));
    expect(JSON.parse(opening.meta ?? '')).not.toHaveProperty('scoreDeltas');
    expect(JSON.parse(endless.meta ?? '')).not.toHaveProperty('scoreDeltas');
    expect(opening.narrative.trim().endsWith('?')).toBe(true);
  });

  it('closes the final round without a question', async () => {
    const { narrative } = await run(context({ round: 10, isFinalRound: true }));
    expect(narrative).not.toContain('?');
  });

  it('writes Ukrainian and Portuguese narratives and summaries', async () => {
    const uk = await run(context({ lang: 'uk' }));
    const pt = await run(context({ lang: 'pt' }));
    expect(uk.narrative).toMatch(/Раунд 3\. Ваше рішення/);
    expect(JSON.parse(uk.meta ?? '').summary).toMatch(/Раунд 3/);
    expect(pt.narrative).toMatch(/Rodada 3\. Você decidiu/);
    expect(JSON.parse(pt.meta ?? '').summary).toMatch(/Rodada 3/);
  });

  it('keeps a realistic story alive for 10 rounds on default deltas', async () => {
    const scores = { cash: 50, morale: 50, reputation: 50 };
    for (let round = 1; round <= 10; round++) {
      const { meta } = await run(context({ round, decision: `Decision ${round}` }));
      const { scoreDeltas } = JSON.parse(meta ?? '');
      for (const key of ['cash', 'morale', 'reputation'] as const) scores[key] += scoreDeltas[key];
      expect(Math.min(scores.cash, scores.morale, scores.reputation)).toBeGreaterThan(10);
    }
  });

  it('streams uneven chunks of at most 12 characters that rejoin exactly', () => {
    const text = `Story text.\n${META_SEPARATOR}\n{"summary":"s"}`;
    const chunks = mockChunks(text, 7);
    expect(chunks.join('')).toBe(text);
    expect(Math.max(...chunks.map((c) => Array.from(c).length))).toBeLessThanOrEqual(12);
    expect(new Set(chunks.map((c) => c.length)).size).toBeGreaterThan(1);
  });
});

describe('mock provider: markers', () => {
  it('lose proposes a cash drop beyond the cap', async () => {
    const { narrative, meta } = await run(context({ decision: `Sell everything ${MOCK_MARKERS.lose}` }));
    expect(JSON.parse(meta ?? '').scoreDeltas).toEqual({ cash: -45, morale: -10, reputation: 5 });
    expect(narrative).not.toContain('[mock:');
  });

  it('fail streams some text, then throws', async () => {
    const seen: string[] = [];
    const error = await (async () => {
      for await (const chunk of mock.streamTurn(context({ decision: `Go ${MOCK_MARKERS.fail}` }))) seen.push(chunk);
    })().catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ProviderError);
    expect(seen.length).toBeGreaterThan(0);
  });

  it('fail-early throws before any text', async () => {
    const seen: string[] = [];
    const error = await (async () => {
      for await (const chunk of mock.streamTurn(context({ decision: `Go ${MOCK_MARKERS.failEarly}` }))) seen.push(chunk);
    })().catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ProviderError);
    expect(seen).toEqual([]);
  });

  it('fail-once fails the first time a decision is seen and succeeds after', async () => {
    const ctx = context({ decision: `Retry me ${Math.random()} ${MOCK_MARKERS.failOnce}` });
    await expect(collect(mock.streamTurn(ctx))).rejects.toBeInstanceOf(ProviderError);
    expect((await collect(mock.streamTurn(ctx))).join('')).toContain(META_SEPARATOR);
  });

  it('bad-meta and no-meta stream broken metadata that the repair call fixes', async () => {
    const bad = context({ decision: `Go ${MOCK_MARKERS.badMeta}` });
    const none = context({ decision: `Go ${MOCK_MARKERS.noMeta}` });
    const badRun = await run(bad);
    expect(JSON.parse(badRun.meta ?? '').summary).not.toEqual(expect.any(String));
    expect((await run(none)).text).not.toContain(META_SEPARATOR);
    for (const ctx of [bad, none]) {
      const repaired = JSON.parse(await mock.repairMeta({ context: ctx, narrative: 'x', invalidMeta: null }));
      expect(repaired.summary).toEqual(expect.any(String));
      expect(Object.keys(repaired.scoreDeltas)).toHaveLength(3);
    }
  });

  it('unrepairable fails the repair call too', async () => {
    const ctx = context({ decision: `Go ${MOCK_MARKERS.unrepairable}` });
    const repaired = await mock.repairMeta({ context: ctx, narrative: 'x', invalidMeta: '{}' });
    expect(() => JSON.parse(repaired)).toThrow();
  });

  it('slow waits about 200 ms per chunk', async () => {
    const iterator = mock.streamTurn(context({ decision: `Go ${MOCK_MARKERS.slow}` }))[Symbol.asyncIterator]();
    const started = Date.now();
    await iterator.next();
    await iterator.next();
    expect(Date.now() - started).toBeGreaterThanOrEqual(390);
    await iterator.return?.();
  });

  it('hang streams a few chunks, then never finishes, and completes on a retry', async () => {
    const decision = `Go ${MOCK_MARKERS.hang} ${Math.random()}`;
    const iterator = mock.streamTurn(context({ decision }))[Symbol.asyncIterator]();
    for (let i = 0; i < 3; i++) expect((await iterator.next()).done).toBe(false);
    const pending = Symbol('pending');
    const winner = await Promise.race([iterator.next(), new Promise((r) => setTimeout(() => r(pending), 50))]);
    expect(winner).toBe(pending);
    expect((await collect(mock.streamTurn(context({ decision })))).join('')).toContain(META_SEPARATOR);
  });
});

describe('mock provider: turning points', () => {
  const article = [
    'Marta Kovalenko is a Ukrainian businesswoman and the founder of Northwind Freight.',
    '== Career ==',
    'In 1998 she bought two used trucks and started a delivery service in Kyiv. Short 2001.',
    'In 2004 she refused a buyout offer from a larger rival. She kept going.',
    'By 2011 the firm moved its headquarters to Lviv.',
    'In 2016 she stepped down as CEO.',
  ].join('\n');

  it('picks up to three year-bearing sentences, copied exactly, titled in the story language', async () => {
    const reply = await mock.generateTurningPoints({ leaderName: 'Marta Kovalenko', articleText: article, articleLang: 'en', lang: 'uk' });
    expect(reply.isBusinessLeader).toBe(true);
    expect(reply.turningPoints.map((tp) => tp.year)).toEqual([1998, 2004, 2011]);
    for (const tp of reply.turningPoints) {
      expect(article).toContain(tp.evidence);
      expect(tp.title).toMatch(/Поворотний момент/);
    }
  });

  it('says a person without business keywords is not a business leader', async () => {
    const poet = 'Elena Voss is a poet. In 2003 she published her first collection of verse.';
    const reply = await mock.generateTurningPoints({ leaderName: 'Elena Voss', articleText: poet, articleLang: 'en', lang: 'en' });
    expect(reply).toEqual({ isBusinessLeader: false, turningPoints: [] });
  });
});
