import { describe, expect, it } from 'vitest';
import { parseTurnMeta, SUMMARY_MAX_CHARS } from './turn-meta';

const valid = '{"summary": "Cash is tight.", "scoreDeltas": {"cash": -5, "morale": 3, "reputation": 0}}';

describe('parseTurnMeta', () => {
  it('reads summary and deltas in realistic mode', () => {
    expect(parseTurnMeta(`\n${valid}\n`, true)).toEqual({
      summary: 'Cash is tight.',
      scoreDeltas: { cash: -5, morale: 3, reputation: 0 },
    });
  });

  it('tolerates code fences, prose around the object and numeric strings', () => {
    const raw = 'Here you go:\n```json\n{"summary":"s","scoreDeltas":{"cash":"+4","morale":"-2","reputation":1.5}}\n```';
    expect(parseTurnMeta(raw, true)?.scoreDeltas).toEqual({ cash: 4, morale: -2, reputation: 1.5 });
  });

  it('requires deltas only when they were requested', () => {
    expect(parseTurnMeta('{"summary": "s"}', true)).toBeNull();
    expect(parseTurnMeta('{"summary": "s"}', false)).toEqual({ summary: 's', scoreDeltas: null });
    expect(parseTurnMeta(valid, false)?.scoreDeltas).toBeNull();
  });

  it.each([
    ['no separator', null],
    ['empty', ''],
    ['not JSON', 'summary: s'],
    ['broken JSON', '{"summary": "s", '],
    ['empty summary', '{"summary": "  ", "scoreDeltas": {"cash": 0, "morale": 0, "reputation": 0}}'],
    ['summary not a string', '{"summary": 42, "scoreDeltas": {"cash": 0, "morale": 0, "reputation": 0}}'],
    ['missing a score', '{"summary": "s", "scoreDeltas": {"cash": 0, "morale": 0}}'],
    ['non-numeric delta', '{"summary": "s", "scoreDeltas": {"cash": "lots", "morale": 0, "reputation": 0}}'],
  ])('rejects %s', (_label, raw) => {
    expect(parseTurnMeta(raw, true)).toBeNull();
  });

  it('cuts an overlong summary', () => {
    const long = JSON.stringify({ summary: 'x'.repeat(5000) });
    expect(parseTurnMeta(long, false)?.summary).toHaveLength(SUMMARY_MAX_CHARS);
  });
});
