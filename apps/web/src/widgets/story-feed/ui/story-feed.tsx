'use client';

import type { Lang, StoryId } from '@you-are/shared';
import { useEffect, useRef } from 'react';
import { TurningPointTitle } from '@/entities/leader';
import { Scorecard } from '@/entities/scorecard';
import { StorySource, StoryText, useStory, type FeedTurn, type StorySession } from '@/entities/story';
import { LANG_NAMES, MODE_NAMES } from '@/shared/config';
import { ErrorNotice, Skeleton } from '@/shared/ui';
import { DecisionForm } from './decision-form';
import { EndScreen } from './end-screen';
import { TurnFailed } from './turn-failed';

export function StoryFeed({ storyId }: { storyId: StoryId }) {
  const { view, reload } = useStory(storyId);

  switch (view.status) {
    case 'loading':
      return (
        <div className="story story-skeleton" role="status">
          <span className="sr-only">Loading the story…</span>
          <Skeleton className="story-skeleton-title" />
          <Skeleton className="story-skeleton-line" />
          <Skeleton className="story-skeleton-line" />
          <Skeleton className="story-skeleton-line" />
        </div>
      );
    case 'failed':
      return <ErrorNotice error={view.error} onRetry={reload} />;
    case 'ready':
      return <StoryView storyId={storyId} session={view.session} reload={reload} />;
  }
}

function turnLabel(round: number): string {
  return round === 0 ? 'Opening' : `Round ${round}`;
}

/** `fresh` marks the decision that was just sent, so its light sweeps in once. */
function TurnItem({ turn, lang, fresh }: { turn: FeedTurn; lang: Lang; fresh: boolean }) {
  return (
    <li className="turn">
      <p className="turn-label">{turnLabel(turn.round)}</p>
      <StoryText text={turn.narrative} lang={lang} />
      {turn.decision !== null && (
        <p className="turn-decision">
          <span className="sr-only">Your decision: </span>
          <span className={fresh ? 'lit lit-fresh' : 'lit'}>{turn.decision}</span>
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
    if (streamingRound === null) return;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    tailRef.current?.scrollIntoView({ block: 'nearest', behavior: still ? 'auto' : 'smooth' });
  }, [streamingRound]);

  return (
    <article className="story">
      <header className="story-header">
        <h1>{story.leaderName}</h1>
        <TurningPointTitle turningPoint={story.turningPoint} lang={story.lang} />
        <p className="story-note">
          {MODE_NAMES[story.mode]} mode, written in {LANG_NAMES[story.lang]}. <StorySource story={story} />
        </p>
      </header>

      {story.mode === 'realistic' && story.status === 'active' && (
        <div className="story-scorecard">
          <Scorecard scores={story.scores} deltas={lastTurn?.scoreDeltas ?? null} />
        </div>
      )}

      <ol className="turns">
        {turns.map((turn) => (
          <TurnItem key={turn.round} turn={turn} lang={story.lang} fresh={turn.round + 1 === streamingRound} />
        ))}
        {stream.phase === 'streaming' && (
          <li className="turn turn-streaming" ref={tailRef} aria-busy="true">
            <p className="turn-label">{turnLabel(stream.round)}</p>
            {stream.text ? (
              <StoryText text={stream.text} lang={story.lang} />
            ) : (
              <p className="text-muted-foreground">Writing the next scene…</p>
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
