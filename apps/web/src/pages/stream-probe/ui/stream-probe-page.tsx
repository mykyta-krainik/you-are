'use client';

import type { StreamEvent } from '@you-are/shared';
import { useState } from 'react';
import { useRequiredUser } from '@/features/auth';
import { ApiError, apiStream } from '@/shared/api';
import { Button, ErrorNotice, Page } from '@/shared/ui';

const CELL = 'border-b border-border px-3 py-1 text-left [overflow-wrap:anywhere]';

type Arrival = { atMs: number; event: StreamEvent };

type ProbeState =
  | { status: 'idle' }
  | { status: 'streaming'; arrivals: Arrival[] }
  | { status: 'finished'; arrivals: Arrival[] }
  | { status: 'failed'; arrivals: Arrival[]; message: string };

/** Deploy probe: shows when each SSE event from /api/health/stream arrives, to prove the rewrite streams. */
export function StreamProbePage() {
  useRequiredUser();
  const [state, setState] = useState<ProbeState>({ status: 'idle' });

  async function run() {
    const started = performance.now();
    const arrivals: Arrival[] = [];
    setState({ status: 'streaming', arrivals });
    try {
      for await (const event of await apiStream('/api/health/stream')) {
        arrivals.push({ atMs: Math.round(performance.now() - started), event });
        setState({ status: 'streaming', arrivals: [...arrivals] });
      }
      setState({ status: 'finished', arrivals });
    } catch (error) {
      const message =
        error instanceof ApiError && error.code === 'unauthorized'
          ? 'Log in first: the probe needs a session.'
          : error instanceof Error
            ? error.message
            : String(error);
      setState({ status: 'failed', arrivals, message });
    }
  }

  return (
    <Page>
      <h1>Stream probe</h1>
      <p>
        Deploy check. Events should arrive spread out over a few seconds, not all at once at the end.
      </p>
      <Button variant="outline" onClick={run} disabled={state.status === 'streaming'}>
        {state.status === 'streaming' ? 'Streaming…' : 'Run probe'}
      </Button>
      {state.status !== 'idle' && (
        <table className="mt-4 border-collapse">
          <thead>
            <tr>
              <th className={CELL}>Arrived (ms)</th>
              <th className={CELL}>Event</th>
              <th className={CELL}>Data</th>
            </tr>
          </thead>
          <tbody>
            {state.arrivals.map(({ atMs, event }, index) => (
              <tr key={index}>
                <td className={CELL}>{atMs}</td>
                <td className={CELL}>{event.event}</td>
                <td className={CELL}>
                  <code>{JSON.stringify(event.data)}</code>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {state.status === 'finished' && <p>Stream closed.</p>}
      {state.status === 'failed' && <ErrorNotice error={{ message: state.message }} />}
    </Page>
  );
}
