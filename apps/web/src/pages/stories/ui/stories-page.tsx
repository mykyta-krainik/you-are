'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { SignedIn } from '@/features/auth';
import { listStories, type StoryListItem } from '@/entities/story';
import { describeError, type ErrorInfo } from '@/shared/api';
import { ROUTES } from '@/shared/config';
import { ErrorNotice } from '@/shared/ui';
import { Header } from '@/widgets/header';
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
      return <p className="muted">Loading your stories…</p>;
    case 'failed':
      return <ErrorNotice error={state.error} onRetry={load} />;
    case 'loaded':
      return state.stories.length === 0 ? (
        <div className="empty">
          <p>No stories yet. Pick a business leader and play through a real turning point of their career.</p>
          <Link href={ROUTES.newStory} className="button primary">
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
      {(user) => (
        <>
          <Header user={user} />
          <main>
            <div className="page-title">
              <h1>My stories</h1>
              <Link href={ROUTES.newStory} className="button primary">
                New story
              </Link>
            </div>
            <StoryList />
          </main>
        </>
      )}
    </SignedIn>
  );
}
