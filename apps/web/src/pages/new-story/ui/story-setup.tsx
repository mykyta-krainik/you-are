'use client';

import { LANGS, type Lang, type StoryId } from '@you-are/shared';
import { useState } from 'react';
import { getTurningPoints, type LeaderCandidate, type TurningPointsResponse } from '@/entities/leader';
import { describeError, type ErrorInfo } from '@/shared/api';
import { LANG_NAMES } from '@/shared/config';
import { ErrorNotice } from '@/shared/ui';
import { LeaderSearch } from './leader-search';
import { TurningPointPicker } from './turning-point-picker';

type TurningPointsState =
  | { status: 'loading' }
  | { status: 'loaded'; data: TurningPointsResponse }
  | { status: 'failed'; error: ErrorInfo };

type Choice = { candidate: LeaderCandidate; lang: Lang; turningPoints: TurningPointsState };

/** Language, leader, turning point and mode, in that order. */
export function StorySetup({ onStarted }: { onStarted: (id: StoryId) => void }) {
  const [lang, setLang] = useState<Lang>('en');
  const [choice, setChoice] = useState<Choice | null>(null);

  function choose(candidate: LeaderCandidate) {
    const request = { candidate, lang };
    const settle = (turningPoints: TurningPointsState) =>
      setChoice((current) =>
        current?.candidate === request.candidate && current.lang === request.lang ? { ...current, turningPoints } : current,
      );
    setChoice({ ...request, turningPoints: { status: 'loading' } });
    getTurningPoints(candidate, lang).then(
      (data) => settle({ status: 'loaded', data }),
      (error: unknown) => settle({ status: 'failed', error: describeError(error) }),
    );
  }

  return (
    <div className="setup">
      <h1>New story</h1>

      <section className="setup-step">
        <label htmlFor="lang">Story language</label>
        <select
          id="lang"
          value={lang}
          disabled={choice !== null}
          onChange={(event) => setLang(LANGS.find((value) => value === event.target.value) ?? 'en')}
        >
          {LANGS.map((value) => (
            <option key={value} value={value}>
              {LANG_NAMES[value]}
            </option>
          ))}
        </select>
        <p className="choice-hint">The story is written in this language. The interface stays in English.</p>
      </section>

      {choice === null ? (
        <LeaderSearch lang={lang} onChoose={choose} />
      ) : (
        <>
          <section className="setup-step chosen">
            <p>
              <strong lang={choice.candidate.wikiLang}>{choice.candidate.title}</strong>
            </p>
            <button type="button" onClick={() => setChoice(null)}>
              Choose someone else
            </button>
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
                : { onRetry: () => choose(choice.candidate) })}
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
