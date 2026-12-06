import { describe, expect, it } from 'vitest';
import { DomainError, RateLimitedError } from '../../domain/errors';
import type { TurnContext } from '../../domain/turn-context';
import { withFallback, type Admit } from './fallback';
import { ProviderError, type LlmProvider, type LlmProviderName } from './provider';

const context: TurnContext = {
  lang: 'en',
  leaderName: 'Marta Kovalenko',
  turningPoint: { id: 'tp1', year: 2004, title: 'Expansion', description: 'A choice.', evidence: 'In 2004 she expanded.' },
  facts: 'Facts.',
  mode: 'realistic',
  round: 1,
  scores: { cash: 50, morale: 50, reputation: 50 },
  summary: '',
  recentTurns: [],
  decision: 'Hire more drivers',
  isFinalRound: false,
};

type Script = { chunks?: string[]; failAfter?: number; reply?: string; error?: ProviderError };

/** A provider that streams `chunks` and fails after `failAfter` of them (0 means before any text). */
function provider(name: LlmProviderName, script: Script) {
  const calls: string[] = [];
  const fail = () => script.error ?? new ProviderError('request_failed', name, 'boom');
  const instance: LlmProvider = {
    name,
    async generateTurningPoints() {
      calls.push('turningPoints');
      if (script.failAfter !== undefined) throw fail();
      return { isBusinessLeader: true, turningPoints: [] };
    },
    async *streamTurn() {
      calls.push('streamTurn');
      for (const [index, chunk] of (script.chunks ?? []).entries()) {
        if (index === script.failAfter) throw fail();
        yield chunk;
      }
      if (script.failAfter !== undefined && script.failAfter >= (script.chunks ?? []).length) throw fail();
    },
    async repairMeta() {
      calls.push('repairMeta');
      if (script.failAfter !== undefined) throw fail();
      return script.reply ?? '{}';
    },
  };
  return { instance, calls };
}

/** Admits the first candidate unless it is listed as exhausted; records every admission. */
function admitter(exhausted: LlmProviderName[] = []) {
  const admitted: (readonly LlmProviderName[])[] = [];
  const admit: Admit = async (candidates) => {
    admitted.push(candidates);
    const name = candidates.find((candidate) => !exhausted.includes(candidate));
    if (!name) throw new RateLimitedError(60);
    return name;
  };
  return { admit, admitted };
}

async function collect(iterable: AsyncIterable<string>): Promise<string[]> {
  const out: string[] = [];
  for await (const chunk of iterable) out.push(chunk);
  return out;
}

describe('withFallback', () => {
  it('falls back once when the primary fails before any text, admitting the fallback request', async () => {
    const primary = provider('openrouter', { chunks: ['never'], failAfter: 0 });
    const fallback = provider('gemini', { chunks: ['Hello ', 'world'] });
    const { admit, admitted } = admitter();
    const gateway = withFallback([primary.instance, fallback.instance], admit);

    expect(await collect(await gateway.streamTurn(context))).toEqual(['Hello ', 'world']);
    expect(admitted).toEqual([['openrouter', 'gemini'], ['gemini']]);
    expect(fallback.calls).toEqual(['streamTurn']);
  });

  it('never falls back after the first chunk was sent', async () => {
    const primary = provider('openrouter', { chunks: ['Hel', 'lo'], failAfter: 1 });
    const fallback = provider('gemini', { chunks: ['other'] });
    const { admit, admitted } = admitter();
    const gateway = withFallback([primary.instance, fallback.instance], admit);

    const seen: string[] = [];
    const run = (async () => {
      for await (const chunk of await gateway.streamTurn(context)) seen.push(chunk);
    })();
    await expect(run).rejects.toMatchObject({ code: 'upstream_failed' });
    expect(seen).toEqual(['Hel']);
    expect(admitted).toHaveLength(1);
    expect(fallback.calls).toEqual([]);
  });

  it('says a story cut off at the output limit was cut off, not that the generator is down', async () => {
    const cut = new ProviderError('output_truncated', 'openrouter', 'the model stopped at its 900-token output limit');
    const primary = provider('openrouter', { chunks: ['Hel', 'lo'], failAfter: 2, error: cut });
    const gateway = withFallback([primary.instance], admitter().admit);

    const run = (async () => {
      for await (const chunk of await gateway.streamTurn(context)) void chunk;
    })();
    await expect(run).rejects.toMatchObject({ code: 'upstream_failed', message: expect.stringContaining('stopped before it finished') });
  });

  it('uses the fallback when admission finds the primary out of quota', async () => {
    const primary = provider('openrouter', { chunks: ['primary'] });
    const fallback = provider('gemini', { chunks: ['fallback'] });
    const { admit, admitted } = admitter(['openrouter']);
    const gateway = withFallback([primary.instance, fallback.instance], admit);

    expect(await collect(await gateway.streamTurn(context))).toEqual(['fallback']);
    expect(admitted).toEqual([['openrouter', 'gemini']]);
    expect(primary.calls).toEqual([]);
  });

  it('rejects streamTurn itself with the rate limit, before any provider is called', async () => {
    const primary = provider('openrouter', { chunks: ['text'] });
    const { admit } = admitter(['openrouter']);
    const gateway = withFallback([primary.instance], admit);

    const error = await gateway.streamTurn(context).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(RateLimitedError);
    expect(error).toMatchObject({ code: 'rate_limited', retryAfterSeconds: 60 });
    expect(primary.calls).toEqual([]);
  });

  it('reports upstream_failed when the only provider fails', async () => {
    const only = provider('mock', { chunks: ['x'], failAfter: 0 });
    const gateway = withFallback([only.instance], admitter().admit);

    await expect(collect(await gateway.streamTurn(context))).rejects.toMatchObject({ code: 'upstream_failed' });
    await expect(
      gateway.generateTurningPoints({ leaderName: 'X', articleText: 'Y', articleLang: 'en', lang: 'en' }),
    ).rejects.toBeInstanceOf(DomainError);
  });

  it('falls back on non-streaming requests and counts each one', async () => {
    const primary = provider('openrouter', { failAfter: 0 });
    const fallback = provider('gemini', { reply: '{"summary":"ok"}' });
    const { admit, admitted } = admitter();
    const errors: LlmProviderName[] = [];
    const gateway = withFallback([primary.instance, fallback.instance], admit, (name) => errors.push(name));

    expect(await gateway.repairMeta({ context, narrative: 'Story.', invalidMeta: null })).toBe('{"summary":"ok"}');
    expect(admitted).toEqual([['openrouter', 'gemini'], ['gemini']]);
    expect(errors).toEqual(['openrouter']);
  });

  it('propagates a rate limit hit while admitting the fallback', async () => {
    const primary = provider('openrouter', { failAfter: 0 });
    const fallback = provider('gemini', {});
    const gateway = withFallback([primary.instance, fallback.instance], admitter(['gemini']).admit);

    await expect(
      gateway.generateTurningPoints({ leaderName: 'X', articleText: 'Y', articleLang: 'en', lang: 'en' }),
    ).rejects.toBeInstanceOf(RateLimitedError);
    expect(fallback.calls).toEqual([]);
  });
});
