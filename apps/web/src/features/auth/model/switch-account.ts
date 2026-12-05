import { forgetStories } from '@/entities/story';
import { setCurrentUser, type User } from '@/entities/user';

/**
 * Login, register and logout: the header and the pages see the new account at once, and nothing
 * the previous account loaded stays in memory for the next one, not even behind the Back button.
 */
export function switchAccount(user: User | null): void {
  forgetStories();
  setCurrentUser(user);
}
