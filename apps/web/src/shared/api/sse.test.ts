import { encodeSseEvent, StreamEventSchema, type StreamEvent } from '@you-are/shared';
import { describe, expect, it } from 'vitest';
import { readSse } from './sse';

const events = StreamEventSchema.array().parse([
  {
    event: 'start',
    data: {
      storyId: '6f1c2d3e-4b5a-4c7d-8e9f-0a1b2c3d4e5f',
      turnId: '7a2b3c4d-5e6f-4a8b-9c0d-1e2f3a4b5c6d',
      round: 0,
    },
  },
  { event: 'delta', data: { text: 'Готівка тане. ' } },
  { event: 'delta', data: { text: 'A decisão é sua 💡\nline two' } },
  { event: 'done', data: { scores: null, scoreDeltas: null, status: 'active' } },
]);

const wire = new TextEncoder().encode(events.map(encodeSseEvent).join(''));

function streamOf(chunks: Uint8Array<ArrayBuffer>[]): ReadableStream<Uint8Array<ArrayBuffer>> {
  return new ReadableStream({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(chunk);
      controller.close();
    },
  });
}

async function collect(chunks: Uint8Array<ArrayBuffer>[]): Promise<StreamEvent[]> {
  const out: StreamEvent[] = [];
  for await (const event of readSse(streamOf(chunks))) out.push(event);
  return out;
}

describe('readSse', () => {
  it('reads every event when the whole stream arrives in one chunk', async () => {
    expect(await collect([wire])).toEqual(events);
  });

  it('reads the same events wherever the stream is split into two chunks', async () => {
    for (let at = 1; at < wire.length; at++) {
      expect(await collect([wire.slice(0, at), wire.slice(at)])).toEqual(events);
    }
  });

  it('reassembles a multi-byte character split across chunks', async () => {
    const bytes = new TextEncoder().encode(encodeSseEvent({ event: 'delta', data: { text: '💡' } }));
    const emojiStart = bytes.indexOf(0xf0);
    const chunks = [bytes.slice(0, emojiStart + 1), bytes.slice(emojiStart + 1, emojiStart + 3), bytes.slice(emojiStart + 3)];
    expect(await collect(chunks)).toEqual([{ event: 'delta', data: { text: '💡' } }]);
  });

  it('reads one byte per chunk', async () => {
    expect(await collect(Array.from(wire, (byte) => Uint8Array.of(byte)))).toEqual(events);
  });

  it('accepts CRLF line endings, including a CR and LF split across chunks', async () => {
    const crlf = new TextEncoder().encode(events.map(encodeSseEvent).join('').replaceAll('\n', '\r\n'));
    for (let at = 1; at < crlf.length; at++) {
      expect(await collect([crlf.slice(0, at), crlf.slice(at)])).toEqual(events);
    }
  });

  it('skips comment frames and drops an unterminated trailing frame', async () => {
    const text = ': keepalive\n\n' + encodeSseEvent({ event: 'delta', data: { text: 'hi' } }) + 'event: delta\ndata: {"te';
    expect(await collect([new TextEncoder().encode(text)])).toEqual([{ event: 'delta', data: { text: 'hi' } }]);
  });

  it('rejects an event that does not match the shared schema', async () => {
    const bad = new TextEncoder().encode('event: delta\ndata: {"text": 42}\n\n');
    await expect(collect([bad])).rejects.toThrow();
  });
});
