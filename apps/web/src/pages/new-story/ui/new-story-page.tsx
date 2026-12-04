'use client';

import type { StoryId } from '@you-are/shared';
import { useState } from 'react';
import { SignedIn } from '@/features/auth';
import { ROUTES } from '@/shared/config';
import { Header } from '@/widgets/header';
import { StoryFeed } from '@/widgets/story-feed';
import { StorySetup } from './story-setup';

/**
 * Once the story starts, its opening streams in place and the address becomes the story's own,
 * so a reload resumes it on the story page.
 */
export function NewStoryPage() {
  const [storyId, setStoryId] = useState<StoryId | null>(null);

  function onStarted(id: StoryId) {
    window.history.replaceState(null, '', ROUTES.story(id));
    setStoryId(id);
  }

  return (
    <SignedIn>
      {(user) => (
        <>
          <Header user={user} />
          <main>{storyId ? <StoryFeed storyId={storyId} /> : <StorySetup onStarted={onStarted} />}</main>
        </>
      )}
    </SignedIn>
  );
}
