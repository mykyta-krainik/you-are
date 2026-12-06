'use client';

import { EyeIcon, EyeOffIcon } from 'lucide-react';
import { useState, type ComponentProps } from 'react';
import { Button } from './button';
import { Input } from './input';

/**
 * A password field with an eye button inside its right edge: an open eye shows the password, a crossed eye hides it.
 * Name it with `<Label htmlFor>`: a label that wrapped it would take the button's text into the field's name.
 */
function PasswordInput({ id, ...props }: Omit<ComponentProps<typeof Input>, 'type'> & { id: string }) {
  const [revealed, setRevealed] = useState(false);
  return (
    <div className="relative">
      <Input id={id} type={revealed ? 'text' : 'password'} className="pr-12" {...props} />
      <Button
        type="button"
        variant="ghost"
        aria-controls={id}
        onClick={() => setRevealed((shown) => !shown)}
        className="absolute inset-y-0 right-0 w-11 text-muted-foreground hover:text-foreground"
      >
        {revealed ? <EyeOffIcon /> : <EyeIcon />}
        <span className="sr-only">{revealed ? 'Hide' : 'Show'} password</span>
      </Button>
    </div>
  );
}

export { PasswordInput };
