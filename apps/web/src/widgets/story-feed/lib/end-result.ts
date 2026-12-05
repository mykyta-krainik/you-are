import { SCORE_NAMES, SCORING, type Scores } from '@you-are/shared';
import { SCORE_LABELS } from '@/entities/scorecard';

const list = new Intl.ListFormat('en', { type: 'conjunction' });

/** The one-sentence result of a finished realistic story: a win, or which score fell and when. */
export function endResult(won: boolean, scores: Scores, decisionCount: number): string {
  if (won) return `You kept the company standing through all ${decisionCount} decisions.`;
  const falls = SCORE_NAMES.filter((name) => scores[name] <= SCORING.lossThreshold).map(
    (name, index) => `${SCORE_LABELS[name].toLowerCase()}${index === 0 ? ' fell' : ''} to ${scores[name]}`,
  );
  return falls.length === 0
    ? `You lost at decision ${decisionCount}.`
    : `You lost at decision ${decisionCount}, when ${list.format(falls)}.`;
}
