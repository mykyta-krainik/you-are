import { generateText, streamText, type LanguageModel } from 'ai';
import { repairPrompt, turnPrompt, turningPointsPrompt, type Prompt } from './prompts';
import { ProviderError, type LlmProvider, type LlmProviderName } from './provider';
import { parseTurningPointsReply } from './turning-points-reply';

const describe = (error: unknown) => (error instanceof Error ? error.message : 'request failed');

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
    try {
      const { text } = await generateText({ ...settings(prompt), timeout: timeoutMs });
      return text;
    } catch (error) {
      throw new ProviderError('request_failed', name, describe(error), { cause: error });
    }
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
      try {
        const { stream } = streamText({ ...settings(turnPrompt(context)), timeout: TIMEOUTS.turn, onError: () => {} });
        for await (const part of stream) {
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
    },

    async repairMeta(input) {
      return complete(repairPrompt(input), TIMEOUTS.repairMs);
    },
  };
}
