import { ERROR_STATUS, type CreateStoryRequest, type StoryId, type StreamEvent } from '@you-are/shared';
import { ApiError } from '@/shared/api';
import { createStory, getStory, retryTurn, sendDecision } from '../api/story-api';
import { reduceSession, sessionFromResponse, type SessionAction, type StorySession } from './story-session';

/**
 * Story sessions live outside React, so a stream keeps running across navigation and remounts,
 * and every view of a story shows the same turn.
 */
const sessions = new Map<StoryId, StorySession>();
const listeners = new Set<() => void>();
/** Bumped by `forgetStories`, so a load the previous account started cannot put its story back. */
let generation = 0;

function notify(): void {
  for (const listener of listeners) listener();
}

function dispatch(id: StoryId, action: SessionAction): void {
  const current = sessions.get(id);
  if (current) sessions.set(id, reduceSession(current, action));
  else if (action.type === 'loaded') sessions.set(id, sessionFromResponse(action.response));
  else return;
  notify();
}

export function getSession(id: StoryId): StorySession | undefined {
  return sessions.get(id);
}

export function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Drops every story in memory: the account changed, and the next one must not see them. */
export function forgetStories(): void {
  generation++;
  sessions.clear();
  notify();
}

/** A story the server reports as not found is dropped, so another account signed in later cannot see it. */
export async function loadStory(id: StoryId): Promise<void> {
  const asked = generation;
  try {
    const response = await getStory(id);
    if (asked === generation) dispatch(id, { type: 'loaded', response });
  } catch (error) {
    if (error instanceof ApiError && error.code === 'not_found' && sessions.delete(id)) notify();
    throw error;
  }
}

async function pipe(id: StoryId, events: AsyncIterable<StreamEvent>): Promise<void> {
  try {
    for await (const event of events) dispatch(id, { type: 'event', event });
  } catch {
    // A broken connection or an unreadable frame; reported as `disconnected` below.
  }
  dispatch(id, { type: 'disconnected' });
}

/**
 * Opens a turn stream. Resolves once the server has accepted the request and the stream is open;
 * throws `ApiError` if it rejected the request, in which case nothing was saved and nothing changes here.
 */
async function playTurn(
  id: StoryId,
  request: { round: number; decision: string | null },
  open: () => Promise<AsyncIterable<StreamEvent>>,
): Promise<void> {
  const events = await open();
  dispatch(id, { type: 'requested', ...request });
  void pipe(id, events);
}

/** `round` is the round being answered. */
export function decide(id: StoryId, round: number, decision: string): Promise<void> {
  return playTurn(id, { round: round + 1, decision }, () => sendDecision(id, { round, decision }));
}

export function retry(id: StoryId, round: number): Promise<void> {
  return playTurn(id, { round, decision: null }, () => retryTurn(id, { round }));
}

/** Creates the story and starts streaming its opening. Resolves with the new story's ID. */
export async function startStory(body: CreateStoryRequest): Promise<StoryId> {
  const events = await createStory(body);
  const first = await events.next();
  if (first.done || first.value.event !== 'start') {
    await events.return(undefined);
    if (!first.done && first.value.event === 'error') {
      const { code, message } = first.value.data;
      throw new ApiError(ERROR_STATUS[code], code, message);
    }
    throw new ApiError(500, 'internal', 'The story stream did not start.');
  }
  const { storyId, round } = first.value.data;
  try {
    await loadStory(storyId);
  } catch (error) {
    await events.return(undefined);
    throw error;
  }
  await playTurn(storyId, { round, decision: null }, async () => events);
  return storyId;
}
