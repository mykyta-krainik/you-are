'use client';

import type { StoryId } from '@you-are/shared';
import { useEffect, useRef } from 'react';
import { TurningPointSummary } from '@/entities/leader';
import { Scorecard } from '@/entities/scorecard';
import { StorySource, StoryText, useStory, type FeedTurn, type StorySession } from '@/entities/story';
import { LANG_NAMES, MODE_NAMES } from '@/shared/config';
import { ErrorNotice } from '@/shared/ui';
import { DecisionForm } from './decision-form';
import { EndScreen } from './end-screen';
import { TurnFailed } from './turn-failed';

export function StoryFeed({ storyId }: { storyId: StoryId }) {
  const { view, reload } = useStory(storyId);

  switch (view.status) {
    case 'loading':
      return <p className="muted">Loading the story…</p>;
    case 'failed':
      return <ErrorNotice error={view.error} onRetry={reload} />;
    case 'ready':
      return <StoryView storyId={storyId} session={view.session} reload={reload} />;
  }
}

function turnLabel(round: number): string {
  return round === 0 ? 'Opening' : `Round ${round}`;
}

function TurnItem({ turn, session }: { turn: FeedTurn; session: StorySession }) {
  return (
    <li className="turn">
      <p className="turn-label">{turnLabel(turn.round)}</p>
      <StoryText text={turn.narrative} lang={session.story.lang} />
      {turn.decision !== null && (
        <p className="turn-decision">
          <span className="turn-decision-label">Your decision</span>
          {turn.decision}
        </p>
      )}
    </li>
  );
}

function StoryView({ storyId, session, reload }: { storyId: StoryId; session: StorySession; reload: () => void }) {
  const { story, turns, stream } = session;
  const lastTurn = turns.at(-1);
  const streamingRound = stream.phase === 'streaming' ? stream.round : null;
  const tailRef = useRef<HTMLLIElement>(null);

  useEffect(() => {
    if (streamingRound !== null) tailRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [streamingRound]);

  return (
    <article className="story">
      <header className="story-header">
        <p className="story-meta">
          {MODE_NAMES[story.mode]} mode · Story in {LANG_NAMES[story.lang]}
        </p>
        <h1>{story.leaderName}</h1>
        <TurningPointSummary turningPoint={story.turningPoint} lang={story.lang} />
        <StorySource story={story} />
      </header>

      {story.mode === 'realistic' && story.status === 'active' && (
        <div className="story-scorecard">
          <Scorecard scores={story.scores} deltas={lastTurn?.scoreDeltas ?? null} />
        </div>
      )}

      <ol className="turns">
        {turns.map((turn) => (
          <TurnItem key={turn.round} turn={turn} session={session} />
        ))}
        {stream.phase === 'streaming' && (
          <li className="turn turn-streaming" ref={tailRef} aria-busy="true">
            <p className="turn-label">{turnLabel(stream.round)}</p>
            {stream.text ? (
              <StoryText text={stream.text} lang={story.lang} />
            ) : (
              <p className="muted">Writing the next scene…</p>
            )}
          </li>
        )}
        {stream.phase === 'failed' && (
          <li className="turn">
            <p className="turn-label">{turnLabel(stream.round)}</p>
            <TurnFailed storyId={storyId} round={stream.round} failure={stream.failure} reload={reload} />
          </li>
        )}
      </ol>

      {story.mode === 'realistic' && story.status !== 'active' ? (
        <EndScreen story={story} turns={turns} />
      ) : (
        lastTurn &&
        stream.phase !== 'failed' && (
          <DecisionForm
            storyId={storyId}
            mode={story.mode}
            round={lastTurn.round}
            generating={stream.phase === 'streaming'}
            reload={reload}
          />
        )
      )}
    </article>
  );
}
