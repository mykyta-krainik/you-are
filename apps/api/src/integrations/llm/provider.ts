import type { Lang } from '@you-are/shared';
import type { TurnContext } from '../../domain/turn-context';

export const LLM_PROVIDERS = ['openrouter', 'gemini', 'anthropic', 'openai', 'mock'] as const;
export type LlmProviderName = (typeof LLM_PROVIDERS)[number];
export type RemoteProviderName = Exclude<LlmProviderName, 'mock'>;

/** Provider and model come only from env (SPEC section 10). */
export type ProviderTarget =
  | { provider: 'mock'; delayMs: number }
  | { provider: RemoteProviderName; model: string; apiKey: string };

export type TurningPointsInput = {
  leaderName: string;
  /** Career-first article text, already cut to the model's budget. */
  articleText: string;
  /** Language of the article text; evidence is copied in it. */
  articleLang: Lang;
  /** Story language for title and description. */
  lang: Lang;
};

/** One item as the model proposed it. The server checks evidence and assigns ids. */
export type TurningPointDraft = { year: number; title: string; description: string; evidence: string };

export type TurningPointsReply = { isBusinessLeader: boolean; turningPoints: TurningPointDraft[] };

export type RepairInput = {
  context: TurnContext;
  /** The story text that already reached the client. */
  narrative: string;
  /** What followed the separator, or null when the separator never came. */
  invalidMeta: string | null;
};

/** One LLM backend. Every method is exactly one provider request, so callers can count it. */
export interface LlmProvider {
  readonly name: LlmProviderName;
  /** Throws `ProviderError` when the reply is not valid JSON of the expected shape. */
  generateTurningPoints(input: TurningPointsInput): Promise<TurningPointsReply>;
  /** Raw model text: narrative, then `META_SEPARATOR`, then the metadata JSON. */
  streamTurn(context: TurnContext): AsyncIterable<string>;
  /** Non-streaming request that returns only the metadata JSON text. */
  repairMeta(input: RepairInput): Promise<string>;
}

/** `output_truncated`: the model stopped at its output cap, so its reply is cut off mid-text. */
export type ProviderErrorKind = 'request_failed' | 'invalid_output' | 'output_truncated' | 'provider_not_implemented';

/** A provider request failed; the fallback chain may try the next provider. */
export class ProviderError extends Error {
  constructor(
    readonly kind: ProviderErrorKind,
    readonly provider: LlmProviderName,
    message: string,
    options?: { cause?: unknown },
  ) {
    super(`${provider}: ${message}`, options);
    this.name = 'ProviderError';
  }
}
