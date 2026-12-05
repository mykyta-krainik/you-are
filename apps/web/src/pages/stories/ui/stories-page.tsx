'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { SignedIn } from '@/features/auth';
import { listStories, type StoryListItem } from '@/entities/story';
import { describeError, type ErrorInfo } from '@/shared/api';
import { ROUTES } from '@/shared/config';
import { buttonVariants, ErrorNotice, Skeleton } from '@/shared/ui';
import { StoryCard } from './story-card';

type ListState =
  | { status: 'loading' }
  | { status: 'loaded'; stories: StoryListItem[] }
  | { status: 'failed'; error: ErrorInfo };

function StoryList() {
  const [state, setState] = useState<ListState>({ status: 'loading' });

  const load = useCallback(() => {
    setState({ status: 'loading' });
    listStories().then(
      (stories) => setState({ status: 'loaded', stories }),
      (error: unknown) => setState({ status: 'failed', error: describeError(error) }),
    );
  }, []);

  useEffect(load, [load]);

  switch (state.status) {
    case 'loading':
      return (
        <div className="story-list" role="status">
          <span className="visually-hidden">Loading your stories…</span>
          <Skeleton className="story-card-skeleton" />
          <Skeleton className="story-card-skeleton" />
        </div>
      );
    case 'failed':
      return <ErrorNotice error={state.error} onRetry={load} />;
    case 'loaded':
      return state.stories.length === 0 ? (
        <div className="empty">
          <p>No stories yet. Pick a business leader and play through a real turning point of their career.</p>
          <Link href={ROUTES.newStory} className={buttonVariants()}>
            Start your first story
          </Link>
        </div>
      ) : (
        <ul className="story-list">
          {state.stories.map((story) => (
            <StoryCard key={story.id} story={story} />
          ))}
        </ul>
      );
  }
}

export function StoriesPage() {
  return (
    <SignedIn>
      <main>
        <div className="page-title">
          <h1>My stories</h1>
          <Link href={ROUTES.newStory} className={buttonVariants()}>
            New story
          </Link>
        </div>
        <StoryList />
      </main>
    </SignedIn>
  );
}
