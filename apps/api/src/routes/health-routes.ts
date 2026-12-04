import { randomUUID } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import type { FastifyPluginAsync, FastifyRequest } from 'fastify';
import { StoryIdSchema, TurnIdSchema } from '@you-are/shared';
import { openEventStream } from './sse';

const PROBE_WORDS = ['Streaming ', 'arrives ', 'in ', 'separate ', 'chunks ', 'through the rewrite.'];
const PROBE_DELAY_MS = 400;

const IP_HEADERS = ['x-forwarded-for', 'x-real-ip', 'x-vercel-forwarded-for'] as const;

/**
 * DEPLOY PROBES, not product features; DEPLOY.md says when to remove them. The stream probe
 * sends SSE frames with delays so the deploy check can confirm that chunks arrive one by one
 * through the web app's /api rewrite. The IP probe shows what the API sees as the client IP.
 */
export function healthRoutes(clientIp: (request: FastifyRequest) => string): FastifyPluginAsync {
  return async (app) => {
    app.get('/api/health/ip', async (request) => ({
      clientIp: clientIp(request),
      socketIp: request.ip,
      headers: Object.fromEntries(IP_HEADERS.map((name) => [name, request.headers[name] ?? null])),
    }));

    app.get('/api/health/stream', async (_request, reply) => {
      const stream = openEventStream(reply);
      stream.send({
        event: 'start',
        data: {
          storyId: StoryIdSchema.parse(randomUUID()),
          turnId: TurnIdSchema.parse(randomUUID()),
          round: 0,
        },
      });
      for (const text of PROBE_WORDS) {
        await sleep(PROBE_DELAY_MS);
        stream.send({ event: 'delta', data: { text } });
      }
      stream.send({ event: 'done', data: { scores: null, scoreDeltas: null, status: 'active' } });
      stream.end();
    });
  };
}
