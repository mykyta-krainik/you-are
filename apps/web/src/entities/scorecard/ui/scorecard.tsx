import type { ScoreDeltas, Scores } from '@you-are/shared';
import { scorecardRows } from '../lib/scorecard-rows';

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
      <span className="scorecard-compact">
        {rows.map((row) => (
          <span key={row.name} className={row.atRisk ? 'score-risk' : undefined}>
            {row.label} {row.value}
          </span>
        ))}
      </span>
    );
  }

  return (
    <dl className="scorecard" aria-label="Scorecard">
      {rows.map((row) => (
        <div key={row.name} className={row.atRisk ? 'score score-risk' : 'score'}>
          <dt>{row.label}</dt>
          <dd>
            <span className="score-value">{row.value}</span>
            {row.atRisk && <span className="visually-hidden">, at risk</span>}
            {row.change && (
              <>
                <span className={`score-change score-${row.change.trend}`} aria-hidden="true">
                  {row.change.text}
                </span>
                <span className="visually-hidden">, {row.change.spoken}</span>
              </>
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}
