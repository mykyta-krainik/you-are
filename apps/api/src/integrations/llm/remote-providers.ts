import { createGoogle } from '@ai-sdk/google';
import { createOpenRouter } from '@openrouter/ai-sdk-provider';
import { createAiSdkProvider } from './ai-sdk-provider';
import { ProviderError, type LlmProvider, type ProviderTarget, type RemoteProviderName } from './provider';

export type RemoteTarget = Exclude<ProviderTarget, { provider: 'mock' }>;

export function createOpenRouterProvider({ model, apiKey }: RemoteTarget): LlmProvider {
  // Reasoning tokens count against the output cap, and anthropic/claude-sonnet-5-5 refuses to turn them off ("Reasoning
  // is mandatory for this endpoint"). `minimal` is the floor it accepts: 0 reasoning tokens in 4 of 4 measured turns,
  // against 300 to 400 by default, which left a 900-token turn too little room for its own metadata.
  return createAiSdkProvider('openrouter', createOpenRouter({ apiKey }).chat(model, { reasoning: { effort: 'minimal' } }));
}

export function createGeminiProvider({ model, apiKey }: RemoteTarget): LlmProvider {
  return createAiSdkProvider('gemini', createGoogle({ apiKey }).languageModel(model));
}

/** A rejected stream, for providers that fail before producing any text. */
function failedStream(error: Error): AsyncIterable<string> {
  return { [Symbol.asyncIterator]: () => ({ next: () => Promise.reject(error) }) };
}

/** Keeps the provider interface for paid adapters that are configured but not built (SPEC section 15 cut list). */
export function createUnimplementedProvider(name: Extract<RemoteProviderName, 'anthropic' | 'openai'>): LlmProvider {
  const error = () =>
    new ProviderError('provider_not_implemented', name, 'adapter is not implemented; use openrouter or gemini');
  return {
    name,
    generateTurningPoints: async () => {
      throw error();
    },
    streamTurn: () => failedStream(error()),
    repairMeta: async () => {
      throw error();
    },
  };
}
