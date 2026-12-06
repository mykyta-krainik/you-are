/** The name of a turn in the feed and in the round menu: round 0 is the opening. */
export function turnLabel(round: number): string {
  return round === 0 ? 'Opening' : `Round ${round}`;
}

/** The id a turn's list item carries, so the round menu can scroll to it. */
export function turnAnchor(round: number): string {
  return `round-${round}`;
}
