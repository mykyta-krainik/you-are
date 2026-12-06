import type { TurnContext } from '../../domain/turn-context';
import { DomainError } from '../../domain/errors';
import { ProviderError, type LlmProvider, type LlmProviderName, type RepairInput, type TurningPointsInput, type TurningPointsReply } from './provider';

/**
 * Consumes quota for ONE provider request and returns which candidate to use (the first with quota left).
 * Throws `RateLimitedError` when the user or every candidate is out of quota.
 */
export type Admit = (candidates: readonly LlmProviderName[]) => Promise<LlmProviderName>;

export interface LlmGateway {
  generateTurningPoints(input: TurningPointsInput): Promise<TurningPointsReply>;
  /** Admits the first request before resolving, so a rate limit surfaces before any stream opens. */
  streamTurn(context: TurnContext): Promise<AsyncIterable<string>>;
  repairMeta(input: RepairInput): Promise<string>;
}

type Attempt = { provider: LlmProvider; rest: readonly LlmProvider[] };

const unavailable = () => new DomainError('upstream_failed', 'The story generator is unavailable, try again');
const cutOff = () => new DomainError('upstream_failed', 'The story generator stopped before it finished, retry this round');

/**
 * Runs each request on the first admitted provider of `chain`. A failure before any text is sent
 * moves on to the next provider once; after the first streamed chunk there is no fallback.
 */
export function withFallback(
  chain: readonly LlmProvider[],
  admit: Admit,
  onError: (provider: LlmProviderName, error: unknown) => void = () => {},
): LlmGateway {
  async function admitNext(candidates: readonly LlmProvider[]): Promise<Attempt> {
    if (candidates.length === 0) throw unavailable();
    const name = await admit(candidates.map((provider) => provider.name));
    const index = candidates.findIndex((provider) => provider.name === name);
    const provider = candidates[index];
    if (!provider) throw new Error(`admit chose ${name}, which is not a candidate`);
    return { provider, rest: candidates.slice(index + 1) };
  }

  async function request<T>(call: (provider: LlmProvider) => Promise<T>): Promise<T> {
    let attempt = await admitNext(chain);
    for (;;) {
      try {
        return await call(attempt.provider);
      } catch (error) {
        onError(attempt.provider.name, error);
        attempt = await admitNext(attempt.rest);
      }
    }
  }

  async function* stream(first: Attempt, context: TurnContext): AsyncGenerator<string> {
    let attempt = first;
    for (;;) {
      let sent = false;
      try {
        for await (const chunk of attempt.provider.streamTurn(context)) {
          if (!chunk) continue;
          sent = true;
          yield chunk;
        }
        return;
      } catch (error) {
        onError(attempt.provider.name, error);
        if (sent) throw error instanceof ProviderError && error.kind === 'output_truncated' ? cutOff() : unavailable();
      }
      attempt = await admitNext(attempt.rest);
    }
  }

  return {
    generateTurningPoints: (input) => request((provider) => provider.generateTurningPoints(input)),
    repairMeta: (input) => request((provider) => provider.repairMeta(input)),
    async streamTurn(context) {
      return stream(await admitNext(chain), context);
    },
  };
}
