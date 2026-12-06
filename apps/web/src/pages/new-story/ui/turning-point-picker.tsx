'use client';

import { MODES, SCORING, type Lang, type Mode, type StoryId } from '@you-are/shared';
import { useState, type FormEvent } from 'react';
import { TurningPointSummary, type LeaderCandidate, type TurningPointsResponse } from '@/entities/leader';
import { startStory } from '@/entities/story';
import { describeError, type ErrorInfo } from '@/shared/api';
import { LANG_NAMES, MODE_NAMES } from '@/shared/config';
import { Button, ErrorNotice, Hint, RadioGroup, RadioGroupChoice } from '@/shared/ui';
import { STEP } from './step';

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
    <form className={STEP} onSubmit={start}>
      <p className="text-muted-foreground">
        Facts from{' '}
        <a href={source.url} target="_blank" rel="noreferrer" lang={source.wikiLang}>
          {source.title}
        </a>{' '}
        on {LANG_NAMES[source.wikiLang]} Wikipedia
        {source.wikiLang !== candidate.wikiLang && ', because the article you chose is short'}.
      </p>

      <RadioGroup render={<fieldset />} value={turningPointId} onValueChange={setTurningPointId}>
        <legend>Pick a turning point</legend>
        {turningPoints.turningPoints.map((turningPoint) => (
          <div key={turningPoint.id}>
            <RadioGroupChoice value={turningPoint.id}>
              <TurningPointSummary turningPoint={turningPoint} lang={lang} />
            </RadioGroupChoice>
            <details className="pt-1 pr-4 pb-0 pl-[2.8125rem] text-[0.85rem] text-muted-foreground">
              <summary>From the article</summary>
              <blockquote lang={source.wikiLang} className="mx-0 my-1 italic">{turningPoint.evidence}</blockquote>
            </details>
          </div>
        ))}
      </RadioGroup>

      <RadioGroup render={<fieldset />} value={mode} onValueChange={setMode}>
        <legend>Mode</legend>
        {MODES.map((value) => (
          <RadioGroupChoice key={value} value={value}>
            <strong>{MODE_NAMES[value]}</strong>
            <Hint>{MODE_TEXT[value]}</Hint>
          </RadioGroupChoice>
        ))}
      </RadioGroup>

      {error && <ErrorNotice error={error} />}
      <Button type="submit" className="self-start" disabled={turningPointId === null || pending}>
        {pending ? 'Starting…' : 'Start the story'}
      </Button>
    </form>
  );
}
