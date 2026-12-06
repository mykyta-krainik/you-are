export type ScrollMetrics = { top: number; height: number };

/**
 * A reader who scrolls up has left the bottom and does not want to be pulled back. Moving up is the signal for every
 * way of scrolling (wheel, touch, keys, scrollbar), and it never happens by itself while the page follows the text:
 * following only goes down. A page that got shorter (the form shrinking) also lowers `top` without the reader's hand.
 */
export function scrolledUp(before: ScrollMetrics, after: ScrollMetrics): boolean {
  return after.top < before.top && after.height >= before.height;
}
