'use client';

import { LIMITS, SCORING, type Mode, type StoryId } from '@you-are/shared';
import { useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react';
import { decide } from '@/entities/story';
import { describeError, type ErrorInfo } from '@/shared/api';
import { useCountdown } from '@/shared/lib';
import { Button, ErrorNotice, Label, Textarea } from '@/shared/ui';

const COUNTER = 'text-[0.875rem] tabular-nums';

type Props = {
  storyId: StoryId;
  mode: Mode;
  /** The round being answered: the last finished turn. */
  round: number;
  /** True while the next turn is being written. */
  generating: boolean;
  reload: () => void;
  /** Called when a decision is sent, before the answer arrives: the feed scrolls down to meet it. */
  onSend?: () => void;
  /** Shown at the end of the question's row, such as the round menu. */
  actions?: ReactNode;
};

export function DecisionForm({ storyId, mode, round, generating, reload, onSend, actions }: Props) {
  const [text, setText] = useState('');
  const [pending, setPending] = useState(false);
  // An error belongs to the round it was raised for; once the story moves on, it no longer applies.
  const [failure, setFailure] = useState<{ round: number; error: ErrorInfo } | null>(null);
  const error = failure?.round === round ? failure.error : null;
  const waiting = useCountdown(error?.retryAt ?? null) > 0;
  const decision = text.trim();
  const full = text.length >= LIMITS.decisionChars;
  const locked = generating || pending;

  async function submit(event?: FormEvent) {
    event?.preventDefault();
    if (!decision || locked || waiting) return;
    onSend?.();
    setPending(true);
    setFailure(null);
    try {
      await decide(storyId, round, decision);
      setText('');
    } catch (caught) {
      setFailure({ round, error: describeError(caught) });
    } finally {
      setPending(false);
    }
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) void submit();
  }

  const label =
    mode === 'realistic' ? `Decision ${round + 1} of ${SCORING.winRounds}: what do you do?` : 'What do you do?';

  return (
    // Sticky: the box stays at the foot of the screen while the story is read above it. Opaque, so text never shows through.
    <form
      className="sticky bottom-0 z-1 flex flex-col gap-3 border-t border-border bg-background pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
      onSubmit={submit}
      aria-busy={locked}
    >
      {/* The row keeps its height when there is no menu yet, so the box does not jump when one appears. */}
      <div className="flex min-h-11 items-center justify-between gap-3">
        <Label htmlFor="decision" className="min-w-0">
          {label}
        </Label>
        {actions}
      </div>
      <Textarea
        id="decision"
        variant="ruled"
        value={text}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={onKeyDown}
        maxLength={LIMITS.decisionChars}
        rows={2}
        className="max-h-[40vh]"
        disabled={locked}
        aria-describedby="decision-count"
        placeholder={generating ? 'Wait for the scene to finish…' : 'Describe your decision in your own words.'}
      />
      <div className="flex items-center justify-between gap-4">
        <span id="decision-count" className={full ? `${COUNTER} text-loss` : `${COUNTER} text-muted-foreground`}>
          {text.length} / {LIMITS.decisionChars}
        </span>
        <span className="sr-only" aria-live="polite">
          {full ? 'Character limit reached.' : ''}
        </span>
        {/* min-w holds its width while the label turns from Decide to Writing… and back. */}
        <Button type="submit" className="min-w-30" disabled={locked || waiting || !decision}>
          {generating ? 'Writing…' : pending ? 'Sending…' : 'Decide'}
        </Button>
      </div>
      {error && (
        <ErrorNotice
          error={error}
          {...(error.code === 'wrong_round' ? { onRetry: reload, retryLabel: 'Reload story' } : {})}
        />
      )}
    </form>
  );
}
