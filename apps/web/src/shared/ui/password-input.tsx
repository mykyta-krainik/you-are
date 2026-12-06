'use client';

import { useState, type ComponentProps } from 'react';
import { Button } from './button';
import { Input } from './input';

/**
 * A password field with a Show / Hide button inside its right edge. Name it with `<Label htmlFor>`: a label that
 * wrapped it would take the button's text into the field's name.
 */
function PasswordInput({ id, ...props }: Omit<ComponentProps<typeof Input>, 'type'> & { id: string }) {
  const [revealed, setRevealed] = useState(false);
  return (
    <div className="relative">
      <Input id={id} type={revealed ? 'text' : 'password'} className="pr-20" {...props} />
      <Button
        type="button"
        variant="ghost"
        aria-controls={id}
        onClick={() => setRevealed((shown) => !shown)}
        className="absolute inset-y-0 right-0 px-4 text-muted-foreground hover:text-foreground"
      >
        {revealed ? 'Hide' : 'Show'}
        <span className="sr-only"> password</span>
      </Button>
    </div>
  );
}

export { PasswordInput };
