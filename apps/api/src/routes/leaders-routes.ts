import type { FastifyPluginAsync } from 'fastify';
import {
  LeaderSearchQuerySchema,
  TurningPointsParamsSchema,
  TurningPointsRequestSchema,
  type LeaderSearchResponse,
  type TurningPointsResponse,
} from '@you-are/shared';
import type { LeadersService } from '../services/leaders/leaders-service';
import type { RateLimiter } from '../services/rate-limiter';
import { sessionOf } from './guards';

export function leadersRoutes({ leaders, limiter }: { leaders: LeadersService; limiter: RateLimiter }) {
  const plugin: FastifyPluginAsync = async (app) => {
    app.get('/api/leaders/search', async (request): Promise<LeaderSearchResponse> => {
      const query = LeaderSearchQuerySchema.parse(request.query);
      await limiter.wikiSearch(sessionOf(request).user.id);
      return leaders.search(query);
    });

    app.post('/api/leaders/:wikiLang/:pageId/turning-points', async (request): Promise<TurningPointsResponse> => {
      const params = TurningPointsParamsSchema.parse(request.params);
      const { lang } = TurningPointsRequestSchema.parse(request.body);
      return leaders.turningPoints(sessionOf(request).user.id, params, lang);
    });
  };
  return plugin;
}
