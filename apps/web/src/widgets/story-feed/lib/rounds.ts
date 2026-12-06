import type { FeedTurn, TurnStream } from '@/entities/story';

/** One line of the round menu. */
export type RoundEntry = {
  round: number;
  /** What the player decided in this round; null while it is still to be answered. */
  decision: string | null;
  /** The newest round: the one being answered or written. */
  current: boolean;
};

/**
 * The rounds a reader can jump to: every finished turn, plus the one being written. The opening alone is
 * not worth a menu, so it comes back empty until there is a second round to go to.
 */
export function roundEntries(turns: FeedTurn[], stream: TurnStream): RoundEntry[] {
  const entries = turns.map((turn) => ({ round: turn.round, decision: turn.decision, current: false }));
  if (stream.phase === 'streaming' && !turns.some((turn) => turn.round === stream.round)) {
    entries.push({ round: stream.round, decision: null, current: false });
  }
  const last = entries.at(-1);
  if (last) last.current = true;
  return entries.length > 1 ? entries : [];
}
