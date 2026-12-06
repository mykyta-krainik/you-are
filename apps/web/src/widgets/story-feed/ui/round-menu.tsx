'use client';

import { ChevronDownIcon } from 'lucide-react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/shared/ui';
import type { RoundEntry } from '../lib/rounds';
import { turnLabel } from '../lib/turn-label';
import { roundsTriggerClassName } from './rounds-trigger';

type Props = { rounds: RoundEntry[]; onJump: (round: number) => void };

/** Every round of the story in one menu; choosing one scrolls that turn into view. */
export function RoundMenu({ rounds, onJump }: Props) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className={roundsTriggerClassName}>
        Rounds
        <ChevronDownIcon aria-hidden className="size-4" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-72 max-w-[calc(100vw-2rem)]">
        {rounds.map((entry) => (
          <DropdownMenuItem key={entry.round} onClick={() => onJump(entry.round)}>
            <span className="flex min-w-0 flex-1 items-baseline gap-3">
              <span className="shrink-0 font-medium">{turnLabel(entry.round)}</span>
              <span className="min-w-0 truncate text-[0.875rem] text-muted-foreground">
                {entry.current ? 'Current' : entry.decision}
              </span>
            </span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
