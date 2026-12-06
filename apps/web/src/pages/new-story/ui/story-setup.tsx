'use client';

import type { Lang, StoryId } from '@you-are/shared';
import dynamic from 'next/dynamic';
import { Activity, useState } from 'react';
import { getTurningPoints, LeaderPhoto, type LeaderCandidate, type TurningPointsResponse } from '@/entities/leader';
import { describeError, type ErrorInfo } from '@/shared/api';
import { LANG_NAMES } from '@/shared/config';
import { Button, ErrorNotice, Hint, Label, SelectPlaceholder } from '@/shared/ui';
import { STEP } from './step';
import { LeaderSearch, type ChooseLeader } from './leader-search';
import { TurningPointPicker } from './turning-point-picker';

type TurningPointsState =
  | { status: 'loading' }
  | { status: 'loaded'; data: TurningPointsResponse }
  | { status: 'failed'; error: ErrorInfo };

/** `exactFor` is the search text when the leader was taken for being the one exact title match. */
type Choice = { candidate: LeaderCandidate; lang: Lang; exactFor: string | null; turningPoints: TurningPointsState };

// Base UI's Select is about 35 KB gzip, more than the rest of shadcn/ui on this page, so it gets its own chunk
// and stays off the route's first JS. Until the chunk arrives the placeholder holds its place, showing English,
// the language every setup starts with.
const LanguageSelect = dynamic(() => import('./language-select').then((module) => module.LanguageSelect), {
  ssr: false,
  loading: () => <SelectPlaceholder>{LANG_NAMES.en}</SelectPlaceholder>,
});

/** Starts loading the language Select early: the page calls it while the session check runs. */
export function preloadLanguageSelect() {
  void import('./language-select');
}

/** Language, leader, turning point and mode, in that order. */
export function StorySetup({ onStarted }: { onStarted: (id: StoryId) => void }) {
  const [lang, setLang] = useState<Lang>('en');
  const [choice, setChoice] = useState<Choice | null>(null);

  const choose: ChooseLeader = (candidate, exactFor) => {
    const request = { candidate, lang, exactFor: exactFor ?? null };
    const settle = (turningPoints: TurningPointsState) =>
      setChoice((current) =>
        current?.candidate === request.candidate && current.lang === request.lang ? { ...current, turningPoints } : current,
      );
    setChoice({ ...request, turningPoints: { status: 'loading' } });
    getTurningPoints(candidate, lang).then(
      (data) => settle({ status: 'loaded', data }),
      (error: unknown) => settle({ status: 'failed', error: describeError(error) }),
    );
  };

  return (
    <div className="flex flex-col gap-5">
      <h1>New story</h1>

      <section className={STEP}>
        <Label htmlFor="lang">Story language</Label>
        <LanguageSelect id="lang" describedBy="lang-hint" value={lang} onChange={setLang} disabled={choice !== null} />
        <Hint id="lang-hint">The story is written in this language. The interface stays in English.</Hint>
      </section>

      {/* Hidden, not unmounted, while a leader is chosen: "Choose someone else" finds the search as it was left. */}
      <Activity mode={choice === null ? 'visible' : 'hidden'}>
        <LeaderSearch lang={lang} onChoose={choose} />
      </Activity>

      {choice !== null && (
        <>
          <section
            role="group"
            aria-label="Chosen leader"
            className="flex flex-wrap items-center justify-between gap-x-3.5 gap-y-3 rounded-lg border border-border bg-card px-4 py-3"
          >
            <LeaderPhoto thumbnail={choice.candidate.thumbnail} name={choice.candidate.title} />
            <div className="flex min-w-0 flex-[1_1_10rem] flex-col gap-0.5">
              <strong lang={choice.candidate.wikiLang}>{choice.candidate.title}</strong>
              {choice.candidate.description && (
                <span className="text-muted-foreground" lang={choice.candidate.wikiLang}>
                  {choice.candidate.description}
                </span>
              )}
              {choice.exactFor !== null && <Hint>Exact match for “{choice.exactFor}”.</Hint>}
            </div>
            <Button variant="outline" className="self-start" onClick={() => setChoice(null)}>
              Choose someone else
            </Button>
          </section>
          {choice.turningPoints.status === 'loading' && (
            <p className="text-muted-foreground" aria-live="polite">
              Reading the Wikipedia article and finding turning points. The first time for a leader can take up to a
              minute.
            </p>
          )}
          {choice.turningPoints.status === 'failed' && (
            <ErrorNotice
              error={choice.turningPoints.error}
              {...(choice.turningPoints.error.code === 'not_a_business_leader'
                ? {}
                : { onRetry: () => choose(choice.candidate, choice.exactFor ?? undefined) })}
            />
          )}
          {choice.turningPoints.status === 'loaded' && (
            <TurningPointPicker
              candidate={choice.candidate}
              lang={choice.lang}
              turningPoints={choice.turningPoints.data}
              onStarted={onStarted}
            />
          )}
        </>
      )}
    </div>
  );
}
