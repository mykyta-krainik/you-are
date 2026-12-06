import { afterEach, describe, expect, it, vi } from 'vitest';
import { createOpenRouterProvider } from './remote-providers';

afterEach(() => vi.unstubAllGlobals());

describe('OpenRouter provider', () => {
  it('asks for the least reasoning the model allows, because reasoning tokens count against the output cap', async () => {
    const bodies: unknown[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: unknown, init?: RequestInit) => {
        bodies.push(JSON.parse(String(init?.body)));
        return Response.json({
          id: 'gen-1',
          model: 'm',
          choices: [{ index: 0, finish_reason: 'stop', message: { role: 'assistant', content: '{"summary":"ok"}' } }],
          usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
        });
      }),
    );
    const provider = createOpenRouterProvider({ provider: 'openrouter', model: 'anthropic/claude-sonnet-5-5', apiKey: 'k' });
    await provider.repairMeta({
      context: {
        lang: 'en', leaderName: 'M', turningPoint: { id: 't', year: 2004, title: 'T', description: 'D', evidence: 'E' },
        facts: 'F', mode: 'endless', round: 1, scores: null, summary: '', recentTurns: [], decision: 'x', isFinalRound: false,
      },
      narrative: 'A story.',
      invalidMeta: null,
    });
    expect(bodies).toHaveLength(1);
    expect(bodies[0]).toMatchObject({ reasoning: { effort: 'minimal' } });
  });
});
