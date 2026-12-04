import { randomUUID } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import type { FastifyPluginAsync } from 'fastify';
import { StoryIdSchema, TurnIdSchema } from '@you-are/shared';
import { openEventStream } from './sse';

const PROBE_WORDS = ['Streaming ', 'arrives ', 'in ', 'separate ', 'chunks ', 'through the rewrite.'];
const PROBE_DELAY_MS = 400;

/**
 * DEPLOY PROBE, not a product feature. Sends SSE frames with delays so the deploy check in
 * DEPLOY.md can confirm that chunks arrive one by one through the web app's /api rewrite.
 */
export const healthRoutes: FastifyPluginAsync = async (app) => {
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
