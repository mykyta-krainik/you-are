import type { Story } from '@you-are/shared';
import Link from 'next/link';
import { Scorecard } from '@/entities/scorecard';
import type { FeedTurn } from '@/entities/story';
import { ROUTES } from '@/shared/config';
import { buttonVariants } from '@/shared/ui';
import { endResult } from '../lib/end-result';

const SECTION_TITLE = 'mx-0 mt-8 mb-3 text-[0.875rem] font-medium text-muted-foreground';

type Props = { story: Extract<Story, { mode: 'realistic' }>; turns: FeedTurn[] };

/** The summary of a finished realistic story, built from saved data with no AI call. */
export function EndScreen({ story, turns }: Props) {
  const decisions = turns.flatMap((turn) => (turn.decision === null ? [] : [{ round: turn.round, text: turn.decision }]));

  return (
    <section aria-labelledby="end-title">
      <h2
        id="end-title"
        className="mx-0 mt-0 mb-8 text-[length:clamp(1.75rem,1.25rem_+_2vw,2.25rem)] leading-[1.2] font-medium text-balance"
      >{endResult(story.status === 'won', story.scores, decisions.length)}</h2>
      <h3 className={SECTION_TITLE}>Final scores</h3>
      <Scorecard scores={story.scores} deltas={turns.at(-1)?.scoreDeltas ?? null} />
      <h3 className={SECTION_TITLE}>Your decisions</h3>
      <ol className="m-0 pl-8">
        {decisions.map((decision) => (
          <li
            key={decision.round}
            className="mb-2 pl-1 whitespace-pre-line [overflow-wrap:anywhere] marker:text-muted-foreground marker:tabular-nums"
          >
            {decision.text}
          </li>
        ))}
      </ol>
      <p className="mx-0 mt-10 mb-0 flex flex-wrap gap-3">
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
