import type { StoryStatus } from '@you-are/shared';
import Link from 'next/link';
import { Scorecard } from '@/entities/scorecard';
import type { StoryListItem } from '@/entities/story';
import { LANG_NAMES, MODE_NAMES, ROUTES } from '@/shared/config';
import { Badge, Card, CardDescription, CardHeader, CardTitle } from '@/shared/ui';

const STATUS: Record<StoryStatus, { text: string; badge: 'default' | 'gain' | 'loss' }> = {
  active: { text: 'In progress', badge: 'default' },
  won: { text: 'Won', badge: 'gain' },
  lost: { text: 'Lost', badge: 'loss' },
};

const updated = new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short' });

export function StoryCard({ story }: { story: StoryListItem }) {
  const decisions = `${story.decisionCount} ${story.decisionCount === 1 ? 'decision' : 'decisions'}`;

  return (
    <li>
      <Card render={<Link href={ROUTES.story(story.id)} />}>
        <CardHeader>
          <CardTitle>{story.leaderName}</CardTitle>
          <Badge variant={STATUS[story.status].badge}>{STATUS[story.status].text}</Badge>
        </CardHeader>
        <span lang={story.lang}>{story.turningPointTitle}</span>
        <CardDescription>
          {MODE_NAMES[story.mode]} · {LANG_NAMES[story.lang]} · {decisions} · {updated.format(new Date(story.updatedAt))}
        </CardDescription>
        {story.mode === 'realistic' && <Scorecard scores={story.scores} compact />}
        <span className="story-card-action">{story.status === 'active' ? 'Resume' : 'View summary'} →</span>
      </Card>
    </li>
  );
}
