'use client';

import type { StoryId } from '@you-are/shared';
import { useEffect, useState } from 'react';
import { SignedIn } from '@/features/auth';
import { ROUTES } from '@/shared/config';
import { Page } from '@/shared/ui';
import { StoryFeed } from '@/widgets/story-feed';
import { preloadLanguageSelect, StorySetup } from './story-setup';

/**
 * Once the story starts, its opening streams in place and the address becomes the story's own,
 * so a reload resumes it on the story page.
 */
export function NewStoryPage() {
  const [storyId, setStoryId] = useState<StoryId | null>(null);
  useEffect(preloadLanguageSelect, []);

  function onStarted(id: StoryId) {
    window.history.replaceState(null, '', ROUTES.story(id));
    setStoryId(id);
  }

  return (
    <SignedIn>
      <Page>{storyId ? <StoryFeed storyId={storyId} /> : <StorySetup onStarted={onStarted} />}</Page>
    </SignedIn>
  );
}
