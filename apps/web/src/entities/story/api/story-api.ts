import {
  StoryListResponseSchema,
  StoryResponseSchema,
  type CreateStoryRequest,
  type DecisionRequest,
  type RetryRequest,
  type StoryId,
  type StoryListItem,
  type StoryResponse,
  type StreamEvent,
} from '@you-are/shared';
import { apiGet, apiStream } from '@/shared/api';

export async function listStories(): Promise<StoryListItem[]> {
  return (await apiGet('/api/stories', StoryListResponseSchema)).stories;
}

export function getStory(id: StoryId): Promise<StoryResponse> {
  return apiGet(`/api/stories/${id}`, StoryResponseSchema);
}

/** Streams round 0 of the new story; its `start` event carries the story ID. */
export function createStory(body: CreateStoryRequest): Promise<AsyncGenerator<StreamEvent>> {
  return apiStream('/api/stories', { method: 'POST', body });
}

export function sendDecision(id: StoryId, body: DecisionRequest): Promise<AsyncGenerator<StreamEvent>> {
  return apiStream(`/api/stories/${id}/decisions`, { method: 'POST', body });
}

export function retryTurn(id: StoryId, body: RetryRequest): Promise<AsyncGenerator<StreamEvent>> {
  return apiStream(`/api/stories/${id}/retry`, { method: 'POST', body });
}
