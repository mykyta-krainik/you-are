import type { FastifyReply } from 'fastify';
import { encodeSseEvent, type StreamEvent } from '@you-are/shared';

/** Takes over the raw response and writes typed SSE frames, each flushed as it is sent. */
export function openEventStream(reply: FastifyReply) {
  reply.hijack();
  const res = reply.raw;
  res.writeHead(200, {
    'content-type': 'text/event-stream; charset=utf-8',
    'cache-control': 'no-cache, no-transform',
    'x-accel-buffering': 'no',
  });
  res.flushHeaders();
  const open = () => !res.writableEnded && !res.destroyed;
  return {
    send(event: StreamEvent) {
      if (open()) res.write(encodeSseEvent(event));
    },
    end() {
      if (open()) res.end();
    },
  };
}
