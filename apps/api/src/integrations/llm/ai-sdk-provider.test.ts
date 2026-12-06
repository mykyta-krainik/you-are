import { APICallError, simulateReadableStream } from 'ai';
import { MockLanguageModelV4 } from 'ai/test';
import { describe, expect, it } from 'vitest';
import type { TurnContext } from '../../domain/turn-context';
import { createAiSdkProvider } from './ai-sdk-provider';
import { OUTPUT_TOKEN_CAPS } from './prompts';
import { ProviderError } from './provider';

const context: TurnContext = {
  lang: 'uk',
  leaderName: 'Marta Kovalenko',
  turningPoint: { id: 'tp1', year: 2004, title: 'Expansion', description: 'A choice.', evidence: 'In 2004 she expanded.' },
  facts: 'Facts.',
  mode: 'endless',
  round: 0,
  scores: null,
  summary: '',
  recentTurns: [],
  decision: null,
  isFinalRound: false,
};

const usage = {
  inputTokens: { total: 1, noCache: 1, cacheRead: undefined, cacheWrite: undefined },
  outputTokens: { total: 1, text: 1, reasoning: undefined },
};

/** What a model reports when it stops at its output cap: 900 tokens, 382 of them spent on reasoning. */
const cappedUsage = {
  inputTokens: usage.inputTokens,
  outputTokens: { total: 900, text: 518, reasoning: 382 },
};

function streamingModel(deltas: string[], finish: 'stop' | 'length' = 'stop') {
  return new MockLanguageModelV4({
    doStream: async () => ({
      stream: simulateReadableStream({
        chunks: [
          { type: 'text-start' as const, id: 't' },
          ...deltas.map((delta) => ({ type: 'text-delta' as const, id: 't', delta })),
          { type: 'text-end' as const, id: 't' },
          {
            type: 'finish' as const,
            finishReason: { unified: finish, raw: undefined },
            usage: finish === 'length' ? cappedUsage : usage,
          },
        ],
      }),
    }),
  });
}

function generatingModel(text: string, finish: 'stop' | 'length' = 'stop') {
  return new MockLanguageModelV4({
    doGenerate: async () => ({
      content: [{ type: 'text', text }],
      finishReason: { unified: finish, raw: undefined },
      usage: finish === 'length' ? cappedUsage : usage,
      warnings: [],
    }),
  });
}

async function collect(iterable: AsyncIterable<string>): Promise<string[]> {
  const out: string[] = [];
  for await (const chunk of iterable) out.push(chunk);
  return out;
}

const serverError = () =>
  new APICallError({
    message: 'overloaded',
    url: 'https://example.invalid',
    requestBodyValues: {},
    statusCode: 503,
    isRetryable: true,
  });

describe('AI SDK provider', () => {
  it('streams text deltas with the language-specific output cap', async () => {
    const model = streamingModel(['Привіт', ', ', 'світе']);
    const chunks = await collect(createAiSdkProvider('openrouter', model).streamTurn(context));
    expect(chunks.join('')).toBe('Привіт, світе');
    expect(model.doStreamCalls[0]?.maxOutputTokens).toBe(OUTPUT_TOKEN_CAPS.turn.uk);
  });

  it('wraps a failed stream request in a ProviderError', async () => {
    const model = new MockLanguageModelV4({
      doStream: async () => {
        throw serverError();
      },
    });
    const error = await collect(createAiSdkProvider('gemini', model).streamTurn(context)).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ProviderError);
    expect(error).toMatchObject({ kind: 'request_failed', provider: 'gemini' });
  });

  it('throws when the provider reports an error after some text', async () => {
    const model = new MockLanguageModelV4({
      doStream: async () => ({
        stream: simulateReadableStream({
          chunks: [
            { type: 'text-start' as const, id: 't' },
            { type: 'text-delta' as const, id: 't', delta: 'Half a sto' },
            { type: 'error' as const, error: serverError() },
          ],
        }),
      }),
    });
    const seen: string[] = [];
    const error = await (async () => {
      for await (const chunk of createAiSdkProvider('openrouter', model).streamTurn(context)) seen.push(chunk);
    })().catch((e: unknown) => e);
    expect(seen).toEqual(['Half a sto']);
    expect(error).toMatchObject({ kind: 'request_failed', provider: 'openrouter' });
  });

  it('fails a turn the model cut off at its output cap, and says how the tokens were spent', async () => {
    // The story text and a half-written summary: it looks like a reply, so only the finish reason tells it is cut off.
    const model = streamingModel(['A story.\n<<<META>>>\n{"summary": "Nvidia has about a mo'], 'length');
    const seen: string[] = [];
    const error = await (async () => {
      for await (const chunk of createAiSdkProvider('openrouter', model).streamTurn(context)) seen.push(chunk);
    })().catch((e: unknown) => e);
    expect(error).toMatchObject({ kind: 'output_truncated', provider: 'openrouter' });
    expect((error as Error).message).toContain(`${OUTPUT_TOKEN_CAPS.turn.uk}-token output limit`);
    expect((error as Error).message).toContain('382 on reasoning');
  });

  it('fails a metadata repair that was cut off, instead of handing back half a JSON object', async () => {
    const provider = createAiSdkProvider('openrouter', generatingModel('{"summary": "Nvidia has', 'length'));
    await expect(provider.repairMeta({ context, narrative: 'x', invalidMeta: null })).rejects.toMatchObject({
      kind: 'output_truncated',
    });
  });

  it('treats an empty stream as invalid output', async () => {
    const error = await collect(createAiSdkProvider('openrouter', streamingModel([])).streamTurn(context)).catch(
      (e: unknown) => e,
    );
    expect(error).toMatchObject({ kind: 'invalid_output' });
  });

  it('makes exactly one request when the provider fails, with no SDK retries', async () => {
    let calls = 0;
    const model = new MockLanguageModelV4({
      doGenerate: async () => {
        calls++;
        throw serverError();
      },
    });
    const provider = createAiSdkProvider('openrouter', model);
    await expect(provider.repairMeta({ context, narrative: 'x', invalidMeta: null })).rejects.toMatchObject({
      kind: 'request_failed',
    });
    expect(calls).toBe(1);
  });

  it('parses turning points from a JSON reply and rejects prose', async () => {
    const reply = '{"isBusinessLeader": true, "turningPoints": [{"year": 2004, "title": "T", "description": "D", "evidence": "E"}]}';
    const input = { leaderName: 'M', articleText: 'A', articleLang: 'en' as const, lang: 'en' as const };
    expect((await createAiSdkProvider('openrouter', generatingModel(reply)).generateTurningPoints(input)).turningPoints).toHaveLength(1);
    await expect(
      createAiSdkProvider('openrouter', generatingModel('I cannot help with that.')).generateTurningPoints(input),
    ).rejects.toMatchObject({ kind: 'invalid_output' });
  });
});
