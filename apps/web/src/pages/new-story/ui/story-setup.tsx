'use client';

import type { Lang, StoryId } from '@you-are/shared';
import dynamic from 'next/dynamic';
import { Activity, useState } from 'react';
import { getTurningPoints, LeaderPhoto, type LeaderCandidate, type TurningPointsResponse } from '@/entities/leader';
import { describeError, type ErrorInfo } from '@/shared/api';
import { LANG_NAMES } from '@/shared/config';
import { Button, ErrorNotice, Label, SelectPlaceholder } from '@/shared/ui';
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
    <div className="setup">
      <h1>New story</h1>

      <section className="setup-step">
        <Label htmlFor="lang">Story language</Label>
        <LanguageSelect id="lang" describedBy="lang-hint" value={lang} onChange={setLang} disabled={choice !== null} />
        <p id="lang-hint" className="hint">
          The story is written in this language. The interface stays in English.
        </p>
      </section>

      {/* Hidden, not unmounted, while a leader is chosen: "Choose someone else" finds the search as it was left. */}
      <Activity mode={choice === null ? 'visible' : 'hidden'}>
        <LeaderSearch lang={lang} onChoose={choose} />
      </Activity>

      {choice !== null && (
        <>
          <section className="setup-step chosen">
            <LeaderPhoto thumbnail={choice.candidate.thumbnail} name={choice.candidate.title} />
            <div className="chosen-text">
              <strong lang={choice.candidate.wikiLang}>{choice.candidate.title}</strong>
              {choice.candidate.description && (
                <span className="muted" lang={choice.candidate.wikiLang}>
                  {choice.candidate.description}
                </span>
              )}
              {choice.exactFor !== null && <span className="hint">Exact match for “{choice.exactFor}”.</span>}
            </div>
            <Button variant="outline" onClick={() => setChoice(null)}>
              Choose someone else
            </Button>
          </section>
          {choice.turningPoints.status === 'loading' && (
            <p className="muted" aria-live="polite">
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
