'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { SignedIn } from '@/features/auth';
import { listStories, type StoryListItem } from '@/entities/story';
import { describeError, type ErrorInfo } from '@/shared/api';
import { ROUTES } from '@/shared/config';
import { buttonVariants, ErrorNotice, Page, Skeleton } from '@/shared/ui';

const LIST = 'm-0 grid list-none gap-3 p-0';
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
        <div className={LIST} role="status">
          <span className="sr-only">Loading your stories…</span>
          <Skeleton className="h-38" />
          <Skeleton className="h-38" />
        </div>
      );
    case 'failed':
      return <ErrorNotice error={state.error} onRetry={load} />;
    case 'loaded':
      return state.stories.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border px-4 py-8 text-center">
          <p>No stories yet. Pick a business leader and play through a real turning point of their career.</p>
          <Link href={ROUTES.newStory} className={buttonVariants()}>
            Start your first story
          </Link>
        </div>
      ) : (
        <ul className={LIST}>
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
      <Page>
        <div className="mb-4 flex items-center justify-between gap-4">
          <h1 className="m-0">My stories</h1>
          <Link href={ROUTES.newStory} className={buttonVariants()}>
            New story
          </Link>
        </div>
        <StoryList />
      </Page>
    </SignedIn>
  );
}
