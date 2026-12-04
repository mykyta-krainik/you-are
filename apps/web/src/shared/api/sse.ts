import { StreamEventSchema, type StreamEvent } from '@you-are/shared';

/** Parses one SSE frame. Returns null for frames without data, such as `: keepalive` comments. */
function parseFrame(frame: string): StreamEvent | null {
  let event = 'message';
  const data: string[] = [];
  for (const line of frame.split('\n')) {
    if (line === '' || line.startsWith(':')) continue;
    const colon = line.indexOf(':');
    const field = colon === -1 ? line : line.slice(0, colon);
    const value = colon === -1 ? '' : line.slice(colon + 1).replace(/^ /, '');
    if (field === 'event') event = value;
    else if (field === 'data') data.push(value);
  }
  if (data.length === 0) return null;
  return StreamEventSchema.parse({ event, data: JSON.parse(data.join('\n')) });
}

/**
 * Reads server-sent events from a fetch body. Frames and multi-byte characters may be split across
 * network chunks; each event is yielded as soon as its terminating blank line arrives.
 * Throws if a frame does not match the shared `StreamEventSchema`.
 */
export async function* readSse(body: ReadableStream<BufferSource>): AsyncGenerator<StreamEvent> {
  const reader = body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = '';
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) return;
      // Normalise CRLF and CR to LF, keeping a trailing CR until the next chunk shows whether LF follows.
      buffer = (buffer + value).replace(/\r\n|\r(?!$)/g, '\n');
      let end = buffer.indexOf('\n\n');
      while (end !== -1) {
        const event = parseFrame(buffer.slice(0, end));
        buffer = buffer.slice(end + 2);
        if (event) yield event;
        end = buffer.indexOf('\n\n');
      }
    }
  } finally {
    await reader.cancel().catch(() => undefined);
  }
}
