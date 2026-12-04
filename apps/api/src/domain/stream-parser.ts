import { META_SEPARATOR } from '@you-are/shared';

/**
 * Splits a model stream into narrative text for the client and the metadata after
 * `META_SEPARATOR`. While in the narrative it holds back the last `separator.length - 1`
 * characters, so a separator split across chunks never reaches the client.
 */
export type StreamParserState =
  | { phase: 'narrative'; held: string }
  | { phase: 'meta'; meta: string };

export const initialParserState: StreamParserState = { phase: 'narrative', held: '' };

const HOLD = META_SEPARATOR.length - 1;

const isHighSurrogate = (code: number) => code >= 0xd800 && code <= 0xdbff;

/** Consumes one chunk; `emit` is narrative text that is now safe to send. */
export function pushChunk(state: StreamParserState, chunk: string): { state: StreamParserState; emit: string } {
  if (state.phase === 'meta') return { state: { phase: 'meta', meta: state.meta + chunk }, emit: '' };

  const buffer = state.held + chunk;
  const at = buffer.indexOf(META_SEPARATOR);
  if (at >= 0) {
    return { state: { phase: 'meta', meta: buffer.slice(at + META_SEPARATOR.length) }, emit: buffer.slice(0, at) };
  }

  let cut = Math.max(0, buffer.length - HOLD);
  // Never split a surrogate pair between what is sent and what is held.
  if (cut > 0 && isHighSurrogate(buffer.charCodeAt(cut - 1))) cut -= 1;
  return { state: { phase: 'narrative', held: buffer.slice(cut) }, emit: buffer.slice(0, cut) };
}

/** Ends the stream: held text is narrative after all; `meta` is null when no separator came. */
export function endStream(state: StreamParserState): { emit: string; meta: string | null } {
  return state.phase === 'meta' ? { emit: '', meta: state.meta } : { emit: state.held, meta: null };
}
