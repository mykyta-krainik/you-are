import type { FastifyPluginAsync, FastifyReply, FastifyRequest } from 'fastify';
import {
  CreateStoryRequestSchema,
  DecisionRequestSchema,
  RetryRequestSchema,
  StoryParamsSchema,
  type StoryListResponse,
  type StoryResponse,
  type StreamEvent,
} from '@you-are/shared';
import type { StoriesService } from '../services/stories/stories-service';
import { sessionOf } from './guards';
import { openEventStream } from './sse';

/**
 * Sends every event as SSE. It keeps reading the generation to the end even after the client
 * disconnects (writes then become no-ops), so the turn is still saved (SPEC section 8).
 */
async function streamEvents(request: FastifyRequest, reply: FastifyReply, events: AsyncIterable<StreamEvent>) {
  const stream = openEventStream(reply);
  try {
    for await (const event of events) stream.send(event);
  } catch (error) {
    request.log.error({ err: error }, 'story stream failed');
    stream.send({ event: 'error', data: { code: 'internal', message: 'Something went wrong', retryable: true } });
  } finally {
    stream.end();
  }
}

export function storiesRoutes({ stories }: { stories: StoriesService }) {
  const plugin: FastifyPluginAsync = async (app) => {
    app.get('/api/stories', async (request): Promise<StoryListResponse> => stories.list(sessionOf(request).user.id));

    app.post('/api/stories', async (request, reply) => {
      const body = CreateStoryRequestSchema.parse(request.body);
      await streamEvents(request, reply, await stories.create(sessionOf(request).user.id, body));
    });

    app.get('/api/stories/:id', async (request): Promise<StoryResponse> => {
      const { id } = StoryParamsSchema.parse(request.params);
      return stories.get(sessionOf(request).user.id, id);
    });

    app.post('/api/stories/:id/decisions', async (request, reply) => {
      const { id } = StoryParamsSchema.parse(request.params);
      const body = DecisionRequestSchema.parse(request.body);
      await streamEvents(request, reply, await stories.decide(sessionOf(request).user.id, id, body));
    });

    app.post('/api/stories/:id/retry', async (request, reply) => {
      const { id } = StoryParamsSchema.parse(request.params);
      const body = RetryRequestSchema.parse(request.body);
      await streamEvents(request, reply, await stories.retry(sessionOf(request).user.id, id, body));
    });
  };
  return plugin;
}
