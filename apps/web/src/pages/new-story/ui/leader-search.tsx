'use client';

import { LIMITS, type Lang } from '@you-are/shared';
import { useState, type FormEvent } from 'react';
import { LeaderPhoto, searchLeaders, type LeaderCandidate } from '@/entities/leader';
import { describeError, type ErrorInfo } from '@/shared/api';
import { LANG_NAMES } from '@/shared/config';
import { Badge, Button, Card, CardDescription, CardTitle, ErrorNotice, Input, Label } from '@/shared/ui';
import { STEP } from './step';

type SearchState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'loaded'; lang: Lang; query: string; candidates: LeaderCandidate[] }
  | { status: 'failed'; error: ErrorInfo };

/** `exactFor` is the query when the candidate was taken because its title is exactly that, not picked from the list. */
export type ChooseLeader = (candidate: LeaderCandidate, exactFor?: string) => void;

type Props = { lang: Lang; onChoose: ChooseLeader };

export function LeaderSearch({ lang, onChoose }: Props) {
  const [query, setQuery] = useState('');
  const [state, setState] = useState<SearchState>({ status: 'idle' });

  async function search(event: FormEvent) {
    event.preventDefault();
    const q = query.trim();
    if (!q) return;
    setState({ status: 'loading' });
    try {
      const { candidates, exact } = await searchLeaders(q, lang);
      setState({ status: 'loaded', lang, query: q, candidates });
      if (exact) onChoose(exact, q);
    } catch (error) {
      setState({ status: 'failed', error: describeError(error) });
    }
  }

  return (
    <section className={STEP} aria-labelledby="leader-label">
      <form className="flex flex-col gap-1" onSubmit={search}>
        <Label id="leader-label" htmlFor="leader">
          Business leader
        </Label>
        <div className="flex gap-2">
          <Input
            id="leader"
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            maxLength={LIMITS.leaderNameChars}
            placeholder="For example, Tim Cook"
            autoComplete="off"
            required
          />
          <Button type="submit" variant="outline" disabled={state.status === 'loading' || !query.trim()}>
            {state.status === 'loading' ? 'Searching…' : 'Search'}
          </Button>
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
    return <p className="text-muted-foreground">No person on Wikipedia matches “{query}”. Check the spelling or try the full name.</p>;
  }
  return (
    <>
      <p className="text-muted-foreground">Choose the right person:</p>
      <ul className="m-0 grid list-none gap-3 p-0">
        {candidates.map((candidate) => (
          <li key={`${candidate.wikiLang}:${candidate.pageId}`}>
            <Card render={<button type="button" onClick={() => onChoose(candidate)} />}>
              <span className="flex items-start gap-3.5">
                <LeaderPhoto thumbnail={candidate.thumbnail} name={candidate.title} />
                <span className="flex min-w-0 flex-col gap-1 [&_[data-slot=card-description]]:line-clamp-2">
                  <CardTitle lang={candidate.wikiLang}>{candidate.title}</CardTitle>
                  {candidate.description && (
                    <CardDescription lang={candidate.wikiLang}>{candidate.description}</CardDescription>
                  )}
                </span>
              </span>
            </Card>
            <p className="mx-0 mt-1.5 mb-0 flex items-center gap-3 px-4 text-[0.85rem]">
              {candidate.wikiLang !== lang && <Badge>{LANG_NAMES[candidate.wikiLang]} Wikipedia</Badge>}
              <a href={candidate.url} target="_blank" rel="noreferrer">
                Open on Wikipedia
              </a>
            </p>
          </li>
        ))}
      </ul>
    </>
  );
}
