import { SCORING, type Story } from '@you-are/shared';
import Link from 'next/link';
import { Scorecard } from '@/entities/scorecard';
import type { FeedTurn } from '@/entities/story';
import { ROUTES } from '@/shared/config';

type Props = { story: Extract<Story, { mode: 'realistic' }>; turns: FeedTurn[] };

/** The summary of a finished realistic story, built from saved data with no AI call. */
export function EndScreen({ story, turns }: Props) {
  const won = story.status === 'won';
  const decisions = turns.flatMap((turn) => (turn.decision === null ? [] : [{ round: turn.round, text: turn.decision }]));

  return (
    <section className={won ? 'end-screen end-won' : 'end-screen end-lost'} aria-labelledby="end-title">
      <p className="end-result">{won ? 'You won' : 'You lost'}</p>
      <h2 id="end-title">
        {won
          ? `The company came through all ${decisions.length} decisions.`
          : `A score fell to ${SCORING.lossThreshold} or below after ${decisions.length} ${decisions.length === 1 ? 'decision' : 'decisions'}.`}
      </h2>
      <h3>Final scores</h3>
      <Scorecard scores={story.scores} deltas={turns.at(-1)?.scoreDeltas ?? null} />
      <h3>Your decisions</h3>
      <ol className="decision-list">
        {decisions.map((decision) => (
          <li key={decision.round}>{decision.text}</li>
        ))}
      </ol>
      <p className="actions">
        <Link href={ROUTES.newStory} className="button primary">
          Start a new story
        </Link>
        <Link href={ROUTES.stories} className="button">
          My stories
        </Link>
      </p>
    </section>
  );
}
