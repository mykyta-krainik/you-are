import { createMockProvider } from './mock-provider';
import type { LlmProvider, ProviderTarget, RemoteProviderName } from './provider';
import {
  createGeminiProvider,
  createOpenRouterProvider,
  createUnimplementedProvider,
  type RemoteTarget,
} from './remote-providers';

type MockTarget = Extract<ProviderTarget, { provider: 'mock' }>;

const FACTORIES: { mock: (target: MockTarget) => LlmProvider } & Record<
  RemoteProviderName,
  (target: RemoteTarget) => LlmProvider
> = {
  mock: ({ delayMs }) => createMockProvider({ delayMs }),
  openrouter: createOpenRouterProvider,
  gemini: createGeminiProvider,
  anthropic: () => createUnimplementedProvider('anthropic'),
  openai: () => createUnimplementedProvider('openai'),
};

/** The provider for one env-configured target. */
export function createProvider(target: ProviderTarget): LlmProvider {
  return target.provider === 'mock' ? FACTORIES.mock(target) : FACTORIES[target.provider](target);
}
