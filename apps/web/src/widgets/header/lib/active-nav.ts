import { ROUTES } from '@/shared/config';

export type NavState = 'page' | 'section' | null;

/**
 * Where a header link stands for the current path. `page` is the link to the page itself; `section` is the link to
 * the section the page belongs to, so a story still lights My stories. New story is its own page, not part of the list.
 */
export function navState(href: string, pathname: string | null): NavState {
  if (pathname === null) return null;
  if (pathname === href) return 'page';
  if (href === ROUTES.stories && pathname.startsWith(`${ROUTES.stories}/`) && pathname !== ROUTES.newStory) {
    return 'section';
  }
  return null;
}
