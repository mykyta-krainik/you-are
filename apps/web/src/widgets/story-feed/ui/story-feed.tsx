'use client';

import type { Lang, StoryId } from '@you-are/shared';
import { useCallback, useMemo } from 'react';
import dynamic from 'next/dynamic';
import { TurningPointTitle } from '@/entities/leader';
import { Scorecard } from '@/entities/scorecard';
import { StorySource, StoryText, useStory, type FeedTurn, type StorySession } from '@/entities/story';
import { LANG_NAMES, MODE_NAMES } from '@/shared/config';
import { ErrorNotice, Skeleton } from '@/shared/ui';
import { DecisionForm } from './decision-form';
import { EndScreen } from './end-screen';
import { TurnFailed } from './turn-failed';
import { useFollowBottom } from '../lib/use-follow-bottom';
import { roundEntries } from '../lib/rounds';
import { turnAnchor, turnLabel } from '../lib/turn-label';
import { RoundsPlaceholder } from './rounds-trigger';

// Base UI's Menu is too heavy for the story page's first load, so it gets its own chunk. Until it arrives the
// look-alike button holds its place, and no one needs the menu in that first moment.
const RoundMenu = dynamic(() => import('./round-menu').then((module) => module.RoundMenu), {
  ssr: false,
  loading: () => <RoundsPlaceholder />,
});

/** One reading column, turns separated by space and the player's lit words. */
const STORY = 'mx-auto max-w-150';
/** `scroll-mt` clears the sticky scorecard when the round menu scrolls a turn to the top. */
const TURN = 'mb-12 scroll-mt-20';
const TURN_LABEL = 'mx-0 mt-0 mb-3 text-[0.875rem] text-muted-foreground';

export function StoryFeed({ storyId }: { storyId: StoryId }) {
  const { view, reload } = useStory(storyId);

  switch (view.status) {
    case 'loading':
      return (
        <div className={`${STORY} mt-6 grid gap-3`} role="status">
          <span className="sr-only">Loading the story…</span>
          <Skeleton className="mb-5 h-14 w-3/5" />
          <Skeleton className="h-[1.2rem]" />
          <Skeleton className="h-[1.2rem]" />
          <Skeleton className="h-[1.2rem]" />
        </div>
      );
    case 'failed':
      return <ErrorNotice error={view.error} onRetry={reload} />;
    case 'ready':
      return <StoryView storyId={storyId} session={view.session} reload={reload} />;
  }
}

/** The player's own words under brass lamplight, in the face they were typed in. */
const LIT =
  'box-decoration-clone px-[0.4em] py-[0.3em] text-lit whitespace-pre-line [background:linear-gradient(var(--brass-wash),var(--brass-wash))_no-repeat_0_0/100%_100%] [overflow-wrap:anywhere]';

/** `fresh` marks the decision that was just sent, so its light sweeps in once. */
function TurnItem({ turn, lang, fresh }: { turn: FeedTurn; lang: Lang; fresh: boolean }) {
  return (
    <li id={turnAnchor(turn.round)} className={TURN}>
      <p className={TURN_LABEL}>{turnLabel(turn.round)}</p>
      <StoryText text={turn.narrative} lang={lang} />
      {turn.decision !== null && (
        <p className="mx-0 mt-6 mb-0 text-[1.0625rem] leading-[1.8] font-medium">
          <span className="sr-only">Your decision: </span>
          <span className={fresh ? `${LIT} animate-lit motion-reduce:animate-none` : LIT}>{turn.decision}</span>
        </p>
      )}
    </li>
  );
}

function StoryView({ storyId, session, reload }: { storyId: StoryId; session: StorySession; reload: () => void }) {
  const { story, turns, stream } = session;
  const lastTurn = turns.at(-1);
  const streamingRound = stream.phase === 'streaming' ? stream.round : null;
  const streamed = stream.phase === 'streaming' ? stream.text.length : 0;
  const { pin, unpin } = useFollowBottom(`${turns.length}:${stream.phase}:${streamed}`, streamingRound !== null);
  const rounds = useMemo(() => roundEntries(turns, stream), [turns, stream]);

  const jumpTo = useCallback(
    (round: number) => {
      unpin();
      const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      document.getElementById(turnAnchor(round))?.scrollIntoView({ block: 'start', behavior: still ? 'auto' : 'smooth' });
    },
    [unpin],
  );

  return (
    <article className={STORY}>
      <header className="mx-0 mt-6 mb-8">
        <h1 className="mx-0 mt-0 mb-4 text-[length:clamp(2.5rem,1.5rem_+_4vw,3.5rem)] leading-[1.05] tracking-[-0.01em] text-balance">
          {story.leaderName}
        </h1>
        <TurningPointTitle turningPoint={story.turningPoint} lang={story.lang} />
        <p className="mx-0 mt-5 mb-0 text-[0.875rem] text-muted-foreground">
          {MODE_NAMES[story.mode]} mode, written in {LANG_NAMES[story.lang]}. <StorySource story={story} />
        </p>
      </header>

      {story.mode === 'realistic' && story.status === 'active' && (
        <div className="sticky top-0 z-1 mb-10 border-b border-border bg-background py-3">
          <Scorecard scores={story.scores} deltas={lastTurn?.scoreDeltas ?? null} />
        </div>
      )}

      <ol className="m-0 list-none p-0">
        {turns.map((turn) => (
          <TurnItem key={turn.round} turn={turn} lang={story.lang} fresh={turn.round + 1 === streamingRound} />
        ))}
        {stream.phase === 'streaming' && (
          <li id={turnAnchor(stream.round)} className={TURN} aria-busy="true">
            <p className={TURN_LABEL}>{turnLabel(stream.round)}</p>
            {stream.text ? (
              <StoryText text={stream.text} lang={story.lang} streaming />
            ) : (
              <p className="text-muted-foreground">Writing the next scene…</p>
            )}
          </li>
        )}
        {stream.phase === 'failed' && (
          <li id={turnAnchor(stream.round)} className={TURN}>
            <p className={TURN_LABEL}>{turnLabel(stream.round)}</p>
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
            onSend={pin}
            actions={rounds.length > 0 ? <RoundMenu rounds={rounds} onJump={jumpTo} /> : undefined}
          />
        )
      )}
    </article>
  );
}
