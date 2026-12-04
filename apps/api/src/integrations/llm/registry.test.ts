import { describe, expect, it } from 'vitest';
import { createProvider } from './registry';

describe('createProvider', () => {
  it.each(['openrouter', 'gemini'] as const)('builds the %s provider from env config without a request', (provider) => {
    expect(createProvider({ provider, model: 'some/model', apiKey: 'test-key' }).name).toBe(provider);
  });

  it('builds the mock provider', () => {
    expect(createProvider({ provider: 'mock', delayMs: 0 }).name).toBe('mock');
  });

  it.each(['anthropic', 'openai'] as const)('keeps %s as a stub that fails clearly', async (provider) => {
    const stub = createProvider({ provider, model: 'm', apiKey: 'k' });
    const input = { leaderName: 'X', articleText: 'Y', articleLang: 'en', lang: 'en' } as const;
    await expect(stub.generateTurningPoints(input)).rejects.toMatchObject({ kind: 'provider_not_implemented', provider });
    const iterator = stub.streamTurn({} as never)[Symbol.asyncIterator]();
    await expect(iterator.next()).rejects.toMatchObject({ kind: 'provider_not_implemented' });
  });
});
