import { SCORING, StoryResponseSchema, type StoryResponse, type StreamEvent } from '@you-are/shared';
import { describe, expect, it } from 'vitest';
import { reduceSession, sessionFromResponse, type SessionAction, type StorySession } from './story-session';

const STORY_ID = '6f1c2d3e-4b5a-4c7d-8e9f-0a1b2c3d4e5f';
const AT = '2026-01-01T00:00:00.000Z';
const start = { cash: SCORING.start, morale: SCORING.start, reputation: SCORING.start };

function response(
  mode: 'realistic' | 'endless',
  turns: { round: number; status: 'done' | 'generating' | 'failed'; decision?: string }[],
): StoryResponse {
  return StoryResponseSchema.parse({
    story: {
      id: STORY_ID,
      lang: 'uk',
      wikiLang: 'en',
      pageId: 42,
      leaderName: 'Tim Cook',
      turningPoint: { id: 'tp1', year: 2011, title: 'CEO', description: 'Takes over.', evidence: 'Cook became CEO' },
      mode,
      status: 'active',
      scores: mode === 'realistic' ? start : null,
      createdAt: AT,
      updatedAt: AT,
    },
    turns: turns.map(({ round, status, decision }, index) => ({
      id: `7a2b3c4d-5e6f-4a8b-9c0d-1e2f3a4b5c6${index}`,
      round,
      status,
      decision: decision ?? null,
      narrative: status === 'done' ? `Scene ${round}` : null,
      scoreDeltas: null,
      createdAt: AT,
    })),
  });
}

const event = (e: StreamEvent): SessionAction => ({ type: 'event', event: e });
const delta = (text: string) => event({ event: 'delta', data: { text } });

function run(state: StorySession, ...actions: SessionAction[]): StorySession {
  return actions.reduce(reduceSession, state);
}

describe('sessionFromResponse', () => {
  it('shows finished turns and waits for a decision when the last turn is done', () => {
    const session = sessionFromResponse(response('realistic', [{ round: 0, status: 'done' }]));
    expect(session.turns).toEqual([{ round: 0, narrative: 'Scene 0', decision: null, scoreDeltas: null }]);
    expect(session.stream).toEqual({ phase: 'idle' });
  });

  it.each(['failed', 'generating'] as const)('resumes a %s last turn as a retryable failure', (status) => {
    const session = sessionFromResponse(
      response('realistic', [
        { round: 1, status },
        { round: 0, status: 'done', decision: 'Cut costs' },
      ]),
    );
    expect(session.turns.map((turn) => turn.round)).toEqual([0]);
    expect(session.turns[0]?.decision).toBe('Cut costs');
    expect(session.stream).toMatchObject({ phase: 'failed', round: 1, failure: { retryable: true } });
  });
});

describe('reduceSession', () => {
  const ready = sessionFromResponse(response('realistic', [{ round: 0, status: 'done' }]));

  it('records the decision and streams the next round', () => {
    const state = run(ready, { type: 'requested', round: 1, decision: 'Cut costs' });
    expect(state.turns[0]?.decision).toBe('Cut costs');
    expect(state.stream).toEqual({ phase: 'streaming', round: 1, text: '' });
  });

  it('accumulates delta text in arrival order', () => {
    const state = run(ready, { type: 'requested', round: 1, decision: 'Go' }, delta('Готівка '), delta('тане.\n\n'), delta('Далі?'));
    expect(state.stream).toEqual({ phase: 'streaming', round: 1, text: 'Готівка тане.\n\nДалі?' });
  });

  it('on done appends the streamed turn and applies the server scores and status', () => {
    const scores = { cash: 8, morale: 60, reputation: 45 };
    const scoreDeltas = { cash: -20, morale: 10, reputation: -5 };
    const state = run(
      ready,
      { type: 'requested', round: 1, decision: 'Go' },
      delta('The end.'),
      event({ event: 'done', data: { scores, scoreDeltas, status: 'lost' } }),
    );
    expect(state.turns.at(-1)).toEqual({ round: 1, narrative: 'The end.', decision: null, scoreDeltas });
    expect(state.story).toMatchObject({ scores, status: 'lost' });
    expect(state.stream).toEqual({ phase: 'done', round: 1 });
  });

  it('keeps an endless story active with no scores', () => {
    const endless = sessionFromResponse(response('endless', [{ round: 0, status: 'done' }]));
    const state = run(
      endless,
      { type: 'requested', round: 1, decision: 'Go' },
      delta('More.'),
      event({ event: 'done', data: { scores: null, scoreDeltas: null, status: 'active' } }),
    );
    expect(state.story).toMatchObject({ mode: 'endless', scores: null, status: 'active' });
    expect(state.turns).toHaveLength(2);
  });

  it.each([true, false])('on an error event fails the turn with retryable %s', (retryable) => {
    const state = run(
      ready,
      { type: 'requested', round: 1, decision: 'Go' },
      delta('Half a sce'),
      event({ event: 'error', data: { code: 'upstream_failed', message: 'provider down', retryable } }),
    );
    expect(state.stream).toMatchObject({ phase: 'failed', round: 1, failure: { retryable } });
    expect(state.turns.map((turn) => turn.round)).toEqual([0]);
  });

  it('fails a turn whose stream closes before done', () => {
    const state = run(ready, { type: 'requested', round: 1, decision: 'Go' }, delta('Half'), { type: 'disconnected' });
    expect(state.stream).toMatchObject({ phase: 'failed', round: 1, failure: { retryable: true } });
  });

  it('retries a failed turn from empty text and keeps the earlier decision', () => {
    const failed = run(
      ready,
      { type: 'requested', round: 1, decision: 'Go' },
      delta('Broken'),
      event({ event: 'error', data: { code: 'upstream_failed', message: 'x', retryable: true } }),
    );
    const retried = run(failed, { type: 'requested', round: 1, decision: null });
    expect(retried.stream).toEqual({ phase: 'streaming', round: 1, text: '' });
    expect(retried.turns[0]?.decision).toBe('Go');

    const done = run(
      retried,
      delta('Fixed.'),
      event({ event: 'done', data: { scores: start, scoreDeltas: { cash: 0, morale: 0, reputation: 0 }, status: 'active' } }),
    );
    expect(done.turns.map((turn) => turn.narrative)).toEqual(['Scene 0', 'Fixed.']);
  });

  it('ignores stream events and disconnects when nothing is streaming', () => {
    const done = run(
      ready,
      { type: 'requested', round: 1, decision: 'Go' },
      event({ event: 'done', data: { scores: start, scoreDeltas: null, status: 'active' } }),
    );
    expect(run(done, delta('late'), { type: 'disconnected' })).toEqual(done);
  });

  it('ignores a server copy that arrives while a turn is streaming', () => {
    const streaming = run(ready, { type: 'requested', round: 1, decision: 'Go' }, delta('Live'));
    const stale = response('realistic', [{ round: 0, status: 'done' }, { round: 1, status: 'generating' }]);
    expect(run(streaming, { type: 'loaded', response: stale })).toEqual(streaming);
  });
});
