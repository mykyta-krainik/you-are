import type { ScoreDeltas, Scores } from '@you-are/shared';
import { scorecardRows, type Trend } from '../lib/scorecard-rows';

const TREND: Record<Trend, string> = { up: 'text-gain', down: 'text-loss', flat: 'text-muted-foreground' };

type Props = {
  scores: Scores;
  /** Last round's changes; omit for a plain summary. */
  deltas?: ScoreDeltas | null;
  compact?: boolean;
};

/** The ledger: each score with its last-round change, read aloud as "Cash 51, up 5". */
export function Scorecard({ scores, deltas = null, compact = false }: Props) {
  const rows = scorecardRows(scores, deltas);

  if (compact) {
    return (
      <span className="flex flex-wrap gap-x-4 text-[0.9rem] text-muted-foreground">
        {rows.map((row) => (
          <span key={row.name} className={row.atRisk ? 'text-loss' : undefined}>
            {row.label} {row.value}
          </span>
        ))}
      </span>
    );
  }

  return (
    <dl className="m-0 flex flex-wrap gap-x-8 gap-y-1 tabular-nums phone:gap-x-5" aria-label="Scorecard">
      {rows.map((row) => (
        <div key={row.name} className={row.atRisk ? 'flex items-baseline gap-2 text-loss' : 'flex items-baseline gap-2'}>
          <dt className="text-[0.875rem] text-muted-foreground">{row.label}</dt>
          <dd className="m-0 flex items-baseline gap-1.5">
            <span className="text-[1.125rem] font-semibold">{row.value}</span>
            {row.atRisk && <span className="sr-only">, at risk</span>}
            {row.change && (
              <>
                <span className={`text-[0.875rem] font-medium ${TREND[row.change.trend]}`} aria-hidden="true">
                  {row.change.text}
                </span>
                <span className="sr-only">, {row.change.spoken}</span>
              </>
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}
