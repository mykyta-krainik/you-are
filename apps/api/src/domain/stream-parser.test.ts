import { describe, expect, it } from 'vitest';
import { META_SEPARATOR } from '@you-are/shared';
import { endStream, initialParserState, pushChunk } from './stream-parser';

/** Feeds chunks through the parser and returns every emitted piece plus the metadata. */
function run(chunks: string[]) {
  let state = initialParserState;
  const emitted: string[] = [];
  for (const chunk of chunks) {
    const step = pushChunk(state, chunk);
    state = step.state;
    emitted.push(step.emit);
  }
  const end = endStream(state);
  emitted.push(end.emit);
  return { emitted, text: emitted.join(''), meta: end.meta };
}

const narrative = 'Марта stands at the dock. 🚢 Profits <<< losses; what now?\n';
const meta = '\n{"summary":"s","scoreDeltas":{"cash":1,"morale":2,"reputation":3}}';
const full = `${narrative}${META_SEPARATOR}${meta}`;

describe('stream parser', () => {
  it('never sends the separator, wherever one split falls', () => {
    for (let i = 0; i <= full.length; i += 1) {
      const result = run([full.slice(0, i), full.slice(i)]);
      expect(result.text, `split at ${i}`).toBe(narrative);
      expect(result.meta, `split at ${i}`).toBe(meta);
    }
  });

  it('handles every pair of split points', () => {
    for (let i = 0; i <= full.length; i += 1) {
      for (let j = i; j <= full.length; j += 1) {
        const result = run([full.slice(0, i), full.slice(i, j), full.slice(j)]);
        expect(result.text).toBe(narrative);
        expect(result.meta).toBe(meta);
      }
    }
  });

  it('handles one character per chunk without leaking a separator prefix', () => {
    const result = run([...full]);
    expect(result.text).toBe(narrative);
    expect(result.emitted.some((piece) => piece.includes('<<<M'))).toBe(false);
  });

  it('treats a stream without a separator as all narrative and no metadata', () => {
    const result = run(['Just a story ', 'with no metadata <<<META']);
    expect(result.text).toBe('Just a story with no metadata <<<META');
    expect(result.meta).toBeNull();
  });

  it('keeps surrogate pairs whole in every emitted piece', () => {
    const emoji = '🚀🚀🚀🚀🚀🚀🚀🚀🚀🚀🚀🚀';
    const result = run([emoji.slice(0, 7), emoji.slice(7, 15), emoji.slice(15), META_SEPARATOR, '{}']);
    expect(result.text).toBe(emoji);
    for (const piece of result.emitted) expect(piece).toBe(Buffer.from(piece, 'utf8').toString('utf8'));
  });

  it('collects metadata that arrives over several chunks', () => {
    expect(run(['story', META_SEPARATOR, '{"sum', 'mary":"x"}']).meta).toBe('{"summary":"x"}');
  });
});
