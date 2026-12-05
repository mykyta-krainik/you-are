'use client';

import { LANGS, type Lang } from '@you-are/shared';
import { LANG_NAMES } from '@/shared/config';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui';

const LANG_ITEMS = LANGS.map((value) => ({ value, label: LANG_NAMES[value] }));

type LanguageSelectProps = {
  id: string;
  describedBy: string;
  value: Lang;
  onChange: (lang: Lang) => void;
  disabled: boolean;
};

/** The story language. story-setup loads it on its own chunk: Base UI's Select is most of this page's JS. */
export function LanguageSelect({ id, describedBy, value, onChange, disabled }: LanguageSelectProps) {
  return (
    <Select items={LANG_ITEMS} value={value} onValueChange={(next) => next && onChange(next)} disabled={disabled}>
      <SelectTrigger id={id} aria-describedby={describedBy}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {LANG_ITEMS.map((item) => (
          <SelectItem key={item.value} value={item.value}>
            {item.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
