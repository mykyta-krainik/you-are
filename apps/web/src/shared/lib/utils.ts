/**
 * Joins class names. Unlike shadcn's usual `cn` it does not merge conflicting Tailwind classes,
 * which saves about 11 KB gzip on every route. Nothing needs merging as long as a caller passes
 * only properties the component leaves unset (placement, margin, a height for a skeleton), and a
 * component's variants never set a property its base classes already set.
 */
export function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(' ');
}

/** Base UI props with `className` as a plain string, so a wrapper can join it with its own classes. */
export type WithStringClassName<Props> = Omit<Props, 'className'> & { className?: string };
