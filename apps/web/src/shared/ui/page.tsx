import type { ComponentProps } from 'react';
import { cn } from '@/shared/lib/utils';

/**
 * The one centred column every page sits in: the reading measure, or the narrow one for login and register,
 * with the gutter inside. The header's rule lines up with the same `--page-width`.
 */
export function Page({ narrow = false, className, ...props }: ComponentProps<'main'> & { narrow?: boolean }) {
  return <main className={cn('mx-auto p-(--gutter)', narrow ? 'max-w-(--page-narrow)' : 'max-w-(--page-width)', className)} {...props} />;
}
