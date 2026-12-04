'use client';

import { MODES, SCORING, type Lang, type Mode, type StoryId } from '@you-are/shared';
import { useState, type FormEvent } from 'react';
import { TurningPointSummary, type LeaderCandidate, type TurningPointsResponse } from '@/entities/leader';
import { startStory } from '@/entities/story';
import { describeError, type ErrorInfo } from '@/shared/api';
import { LANG_NAMES, MODE_NAMES } from '@/shared/config';
import { ErrorNotice } from '@/shared/ui';

const MODE_TEXT: Record<Mode, string> = {
  realistic: `Cash, morale and reputation start at ${SCORING.start}. Survive ${SCORING.winRounds} decisions to win; any score at ${SCORING.lossThreshold} or below loses.`,
  endless: 'No scores and no ending. Play as long as you like.',
};

type Props = {
  candidate: LeaderCandidate;
  lang: Lang;
  turningPoints: TurningPointsResponse;
  onStarted: (id: StoryId) => void;
};

export function TurningPointPicker({ candidate, lang, turningPoints, onStarted }: Props) {
  const { source } = turningPoints;
  const [turningPointId, setTurningPointId] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>('realistic');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<ErrorInfo | null>(null);

  async function start(event: FormEvent) {
    event.preventDefault();
    if (turningPointId === null) return;
    setPending(true);
    setError(null);
    try {
      onStarted(
        await startStory({ lang, wikiLang: candidate.wikiLang, pageId: candidate.pageId, turningPointId, mode }),
      );
    } catch (caught) {
      setError(describeError(caught));
      setPending(false);
    }
  }

  return (
    <form className="setup-step" onSubmit={start}>
      <p className="muted">
        Facts from{' '}
        <a href={source.url} target="_blank" rel="noreferrer" lang={source.wikiLang}>
          {source.title}
        </a>{' '}
        on {LANG_NAMES[source.wikiLang]} Wikipedia
        {source.wikiLang !== candidate.wikiLang && ', because the article you chose is short'}.
      </p>

      <fieldset>
        <legend>Pick a turning point</legend>
        <ul className="choices">
          {turningPoints.turningPoints.map((turningPoint) => (
            <li key={turningPoint.id}>
              <label className="choice">
                <input
                  type="radio"
                  name="turning-point"
                  value={turningPoint.id}
                  checked={turningPointId === turningPoint.id}
                  onChange={() => setTurningPointId(turningPoint.id)}
                />
                <TurningPointSummary turningPoint={turningPoint} lang={lang} />
              </label>
              <details className="evidence">
                <summary>From the article</summary>
                <blockquote lang={source.wikiLang}>{turningPoint.evidence}</blockquote>
              </details>
            </li>
          ))}
        </ul>
      </fieldset>

      <fieldset>
        <legend>Mode</legend>
        <ul className="choices">
          {MODES.map((value) => (
            <li key={value}>
              <label className="choice">
                <input type="radio" name="mode" value={value} checked={mode === value} onChange={() => setMode(value)} />
                <span>
                  <strong>{MODE_NAMES[value]}</strong>
                  <span className="choice-hint">{MODE_TEXT[value]}</span>
                </span>
              </label>
            </li>
          ))}
        </ul>
      </fieldset>

      {error && <ErrorNotice error={error} />}
      <button type="submit" className="primary" disabled={turningPointId === null || pending}>
        {pending ? 'Starting…' : 'Start the story'}
      </button>
    </form>
  );
}
