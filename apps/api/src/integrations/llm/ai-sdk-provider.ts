import { generateText, streamText, type LanguageModel } from 'ai';
import { repairPrompt, turnPrompt, turningPointsPrompt, type Prompt } from './prompts';
import { ProviderError, type LlmProvider, type LlmProviderName } from './provider';
import { parseTurningPointsReply } from './turning-points-reply';

const describe = (error: unknown) => (error instanceof Error ? error.message : 'request failed');

type Finished = { finishReason: string; usage: { outputTokens: number | undefined; outputTokenDetails: { reasoningTokens: number | undefined } } };

/**
 * A reply that stopped at the output cap is cut off, whatever it looks like: the story may end mid-sentence or the
 * metadata mid-JSON, and a repair or a retry on the same budget would be cut the same way. The message says how the
 * budget was spent, because the cause is invisible in the text itself.
 */
function failIfTruncated(name: LlmProviderName, { finishReason, usage }: Finished, cap: number): void {
  if (finishReason !== 'length') return;
  const reasoning = usage.outputTokenDetails.reasoningTokens ?? 0;
  throw new ProviderError(
    'output_truncated',
    name,
    `the model stopped at its ${cap}-token output limit (${usage.outputTokens ?? cap} tokens written, ${reasoning} on reasoning)`,
  );
}

/**
 * Every request is bounded, so a stalled provider fails the turn instead of holding it. A story
 * turn plus its repair call stay inside the 90 s generation lock (GENERATION_LOCK_MS).
 */
const TIMEOUTS = {
  turn: { totalMs: 60_000, chunkMs: 20_000 },
  repairMs: 25_000,
  turningPointsMs: 60_000,
} as const;

/**
 * An LlmProvider over any AI SDK language model. `maxRetries: 0` keeps the SDK from retrying on its own,
 * so every request goes through the caller's quota. No abort signal: generation outlives the HTTP client.
 */
export function createAiSdkProvider(name: LlmProviderName, model: LanguageModel): LlmProvider {
  const settings = ({ instructions, prompt, maxOutputTokens, temperature }: Prompt) => ({
    model,
    instructions,
    prompt,
    maxOutputTokens,
    temperature,
    maxRetries: 0,
  });

  async function complete(prompt: Prompt, timeoutMs: number): Promise<string> {
    let result;
    try {
      result = await generateText({ ...settings(prompt), timeout: timeoutMs });
    } catch (error) {
      throw new ProviderError('request_failed', name, describe(error), { cause: error });
    }
    failIfTruncated(name, result, prompt.maxOutputTokens);
    return result.text;
  }

  return {
    name,

    async generateTurningPoints(input) {
      return parseTurningPointsReply(await complete(turningPointsPrompt(input), TIMEOUTS.turningPointsMs), name);
    },

    // ai@7 ends `textStream` silently on a request error, so read the parts stream and throw on `error`.
    async *streamTurn(context) {
      let sent = false;
      let failure: unknown;
      const prompt = turnPrompt(context);
      const result = streamText({ ...settings(prompt), timeout: TIMEOUTS.turn, onError: () => {} });
      try {
        for await (const part of result.stream) {
          if (part.type === 'error' || part.type === 'abort') {
            failure = part.type === 'error' ? part.error : new Error(part.reason ?? 'stream aborted');
            break;
          }
          if (part.type !== 'text-delta' || !part.text) continue;
          sent = true;
          yield part.text;
        }
      } catch (error) {
        failure = error;
      }
      if (failure !== undefined) throw new ProviderError('request_failed', name, describe(failure), { cause: failure });
      if (!sent) throw new ProviderError('invalid_output', name, 'the model returned no text');
      failIfTruncated(name, { finishReason: await result.finishReason, usage: await result.usage }, prompt.maxOutputTokens);
    },

    async repairMeta(input) {
      return complete(repairPrompt(input), TIMEOUTS.repairMs);
    },
  };
}
