import type { ScoreDeltas, Story, StoryResponse, StreamEvent } from '@you-are/shared';
import { messageFor } from '@/shared/api';

/** A finished turn as the feed shows it. */
export type FeedTurn = {
  round: number;
  narrative: string;
  /** The decision typed in response to this turn; null until the user decides. */
  decision: string | null;
  /** What the previous decision changed; null for round 0 and in endless mode. */
  scoreDeltas: ScoreDeltas | null;
};

export type TurnFailure = { message: string; retryable: boolean };

/**
 * The turn after the last finished one. `done` means a stream finished in this session;
 * the feed treats it like `idle`. `failed` covers a failed stream and a turn that the
 * server still lists as failed or generating, both of which the retry endpoint regenerates.
 */
export type TurnStream =
  | { phase: 'idle' }
  | { phase: 'streaming'; round: number; text: string }
  | { phase: 'done'; round: number }
  | { phase: 'failed'; round: number; failure: TurnFailure };

export type StorySession = { story: Story; turns: FeedTurn[]; stream: TurnStream };

export type SessionAction =
  /** A fresh copy of the story from the server. Ignored while a turn is streaming. */
  | { type: 'loaded'; response: StoryResponse }
  /** The server accepted a request and its stream is open. `decision` answers `round - 1`. */
  | { type: 'requested'; round: number; decision: string | null }
  | { type: 'event'; event: StreamEvent }
  /** The connection broke or closed before a `done` or `error` event. */
  | { type: 'disconnected' };

const INTERRUPTED: TurnFailure = {
  message: 'This turn was interrupted or is still being written. Retry in a moment if it does not appear.',
  retryable: true,
};
const FAILED: TurnFailure = { message: 'This turn could not be written. Retry to write it again.', retryable: true };
const DISCONNECTED: TurnFailure = {
  message: 'The connection closed before the turn finished. Retry to write it again.',
  retryable: true,
};

export function sessionFromResponse({ story, turns }: StoryResponse): StorySession {
  const ordered = [...turns].sort((a, b) => a.round - b.round);
  const feed: FeedTurn[] = [];
  for (const turn of ordered) {
    if (turn.status === 'done') {
      feed.push({ round: turn.round, narrative: turn.narrative, decision: turn.decision, scoreDeltas: turn.scoreDeltas });
    }
  }
  const last = ordered.at(-1);
  const stream: TurnStream =
    last === undefined || last.status === 'done'
      ? { phase: 'idle' }
      : { phase: 'failed', round: last.round, failure: last.status === 'generating' ? INTERRUPTED : FAILED };
  return { story, turns: feed, stream };
}

function applyDone(story: Story, done: Extract<StreamEvent, { event: 'done' }>['data']): Story {
  if (story.mode === 'endless') return story;
  return { ...story, scores: done.scores ?? story.scores, status: done.status };
}

function reduceEvent(state: StorySession, event: StreamEvent): StorySession {
  const { stream } = state;
  if (stream.phase !== 'streaming') return state;
  switch (event.event) {
    case 'start':
      return { ...state, stream: { ...stream, round: event.data.round } };
    case 'delta':
      return { ...state, stream: { ...stream, text: stream.text + event.data.text } };
    case 'done':
      return {
        story: applyDone(state.story, event.data),
        turns: [
          ...state.turns.filter((turn) => turn.round < stream.round),
          { round: stream.round, narrative: stream.text, decision: null, scoreDeltas: event.data.scoreDeltas },
        ],
        stream: { phase: 'done', round: stream.round },
      };
    case 'error':
      return {
        ...state,
        stream: {
          phase: 'failed',
          round: stream.round,
          failure: { message: messageFor(event.data.code, event.data.message), retryable: event.data.retryable },
        },
      };
  }
}

export function reduceSession(state: StorySession, action: SessionAction): StorySession {
  switch (action.type) {
    case 'loaded':
      return state.stream.phase === 'streaming' ? state : sessionFromResponse(action.response);
    case 'requested': {
      const { round, decision } = action;
      const turns = state.turns
        .filter((turn) => turn.round < round)
        .map((turn) => (decision !== null && turn.round === round - 1 ? { ...turn, decision } : turn));
      return { ...state, turns, stream: { phase: 'streaming', round, text: '' } };
    }
    case 'event':
      return reduceEvent(state, action.event);
    case 'disconnected':
      return state.stream.phase === 'streaming'
        ? { ...state, stream: { phase: 'failed', round: state.stream.round, failure: DISCONNECTED } }
        : state;
  }
}
