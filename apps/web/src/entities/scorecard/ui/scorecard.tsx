import type { ScoreDeltas, Scores } from '@you-are/shared';
import { scorecardRows } from '../lib/scorecard-rows';

type Props = {
  scores: Scores;
  /** Last round's changes; omit for a plain summary. */
  deltas?: ScoreDeltas | null;
  compact?: boolean;
};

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
            {row.change && (
              <span className={`score-change score-${row.change.trend}`} title="Change in the last round">
                {row.change.text}
              </span>
            )}
            <span className="score-bar" aria-hidden="true">
              <span style={{ width: `${row.percent}%` }} />
            </span>
          </dd>
        </div>
      ))}
    </dl>
  );
}
