import type { Story } from '@you-are/shared';
import Link from 'next/link';
import { Scorecard } from '@/entities/scorecard';
import type { FeedTurn } from '@/entities/story';
import { ROUTES } from '@/shared/config';
import { buttonVariants } from '@/shared/ui';
import { endResult } from '../lib/end-result';

type Props = { story: Extract<Story, { mode: 'realistic' }>; turns: FeedTurn[] };

/** The summary of a finished realistic story, built from saved data with no AI call. */
export function EndScreen({ story, turns }: Props) {
  const decisions = turns.flatMap((turn) => (turn.decision === null ? [] : [{ round: turn.round, text: turn.decision }]));

  return (
    <section className="end-screen" aria-labelledby="end-title">
      <h2 id="end-title">{endResult(story.status === 'won', story.scores, decisions.length)}</h2>
      <h3>Final scores</h3>
      <Scorecard scores={story.scores} deltas={turns.at(-1)?.scoreDeltas ?? null} />
      <h3>Your decisions</h3>
      <ol className="decision-list">
        {decisions.map((decision) => (
          <li key={decision.round}>{decision.text}</li>
        ))}
      </ol>
      <p className="actions">
        <Link href={ROUTES.newStory} className={buttonVariants()}>
          Start a new story
        </Link>
        <Link href={ROUTES.stories} className={buttonVariants({ variant: 'outline' })}>
          My stories
        </Link>
      </p>
    </section>
  );
}
