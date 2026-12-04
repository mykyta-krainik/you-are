'use client';

import { LIMITS, type Lang } from '@you-are/shared';
import { useState, type FormEvent } from 'react';
import { searchLeaders, type LeaderCandidate } from '@/entities/leader';
import { describeError, type ErrorInfo } from '@/shared/api';
import { LANG_NAMES } from '@/shared/config';
import { ErrorNotice } from '@/shared/ui';

type SearchState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'loaded'; lang: Lang; query: string; candidates: LeaderCandidate[] }
  | { status: 'failed'; error: ErrorInfo };

type Props = { lang: Lang; onChoose: (candidate: LeaderCandidate) => void };

export function LeaderSearch({ lang, onChoose }: Props) {
  const [query, setQuery] = useState('');
  const [state, setState] = useState<SearchState>({ status: 'idle' });

  async function search(event: FormEvent) {
    event.preventDefault();
    const q = query.trim();
    if (!q) return;
    setState({ status: 'loading' });
    try {
      setState({ status: 'loaded', lang, query: q, candidates: await searchLeaders(q, lang) });
    } catch (error) {
      setState({ status: 'failed', error: describeError(error) });
    }
  }

  return (
    <section className="setup-step" aria-labelledby="leader-label">
      <form className="search" onSubmit={search}>
        <label id="leader-label" htmlFor="leader">
          Business leader
        </label>
        <div className="search-row">
          <input
            id="leader"
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            maxLength={LIMITS.leaderNameChars}
            placeholder="For example, Tim Cook"
            autoComplete="off"
            required
          />
          <button type="submit" disabled={state.status === 'loading' || !query.trim()}>
            {state.status === 'loading' ? 'Searching…' : 'Search'}
          </button>
        </div>
      </form>

      {state.status === 'failed' && <ErrorNotice error={state.error} />}
      {state.status === 'loaded' && state.lang === lang && (
        <Candidates lang={lang} query={state.query} candidates={state.candidates} onChoose={onChoose} />
      )}
    </section>
  );
}

function Candidates({ lang, query, candidates, onChoose }: Props & { query: string; candidates: LeaderCandidate[] }) {
  if (candidates.length === 0) {
    return <p className="muted">No Wikipedia article matches “{query}”. Check the spelling or try the full name.</p>;
  }
  return (
    <>
      <p className="muted">Choose the right person:</p>
      <ul className="candidates">
        {candidates.map((candidate) => (
          <li key={`${candidate.wikiLang}:${candidate.pageId}`} className="candidate">
            <button type="button" onClick={() => onChoose(candidate)}>
              <strong lang={candidate.wikiLang}>{candidate.title}</strong>
              <span lang={candidate.wikiLang}>{candidate.snippet}</span>
            </button>
            <span className="candidate-links">
              {candidate.wikiLang !== lang && (
                <span className="badge">{LANG_NAMES[candidate.wikiLang]} Wikipedia</span>
              )}
              <a href={candidate.url} target="_blank" rel="noreferrer">
                Open on Wikipedia
              </a>
            </span>
          </li>
        ))}
      </ul>
    </>
  );
}
