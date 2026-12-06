'use client';

import { StoryIdSchema } from '@you-are/shared';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { SignedIn } from '@/features/auth';
import { ROUTES } from '@/shared/config';
import { Page } from '@/shared/ui';
import { StoryFeed } from '@/widgets/story-feed';

export function StoryPage() {
  const params = useParams<{ id: string }>();
  const storyId = StoryIdSchema.safeParse(params?.id);

  return (
    <SignedIn>
      <Page>
        {storyId.success ? (
          <StoryFeed storyId={storyId.data} />
        ) : (
          <p>
            This story does not exist. <Link href={ROUTES.stories}>Back to my stories</Link>
          </p>
        )}
      </Page>
    </SignedIn>
  );
}
