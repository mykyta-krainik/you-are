import type { StoryStatus } from '@you-are/shared';
import Link from 'next/link';
import { Scorecard } from '@/entities/scorecard';
import type { StoryListItem } from '@/entities/story';
import { LANG_NAMES, MODE_NAMES, ROUTES } from '@/shared/config';

const STATUS_TEXT: Record<StoryStatus, string> = { active: 'In progress', won: 'Won', lost: 'Lost' };

const updated = new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short' });

export function StoryCard({ story }: { story: StoryListItem }) {
  const decisions = `${story.decisionCount} ${story.decisionCount === 1 ? 'decision' : 'decisions'}`;

  return (
    <li>
      <Link href={ROUTES.story(story.id)} className="story-card">
        <span className="story-card-head">
          <strong>{story.leaderName}</strong>
          <span className={`badge badge-${story.status}`}>{STATUS_TEXT[story.status]}</span>
        </span>
        <span className="story-card-title" lang={story.lang}>
          {story.turningPointTitle}
        </span>
        <span className="story-card-meta">
          {MODE_NAMES[story.mode]} · {LANG_NAMES[story.lang]} · {decisions} · {updated.format(new Date(story.updatedAt))}
        </span>
        {story.mode === 'realistic' && <Scorecard scores={story.scores} compact />}
        <span className="story-card-action">{story.status === 'active' ? 'Resume' : 'View summary'} →</span>
      </Link>
    </li>
  );
}
