/** The first letter of the email, in the account's one visual mark: there are no profile pictures to show. */
export function initialOf(email: string): string {
  return Array.from(email.trim())[0]?.toUpperCase() ?? '?';
}

/** The avatar's box, shared by the menu's trigger and the placeholder that holds its place while the menu loads. */
export const AVATAR_CLASS =
  'inline-flex size-11 shrink-0 items-center justify-center rounded-full border border-border bg-card font-serif text-[1.125rem] text-foreground select-none';

/** What the header shows until the account menu's code arrives: the avatar, inert. */
export function AvatarPlaceholder({ email }: { email: string }) {
  return (
    <span className={AVATAR_CLASS} aria-hidden="true">
      {initialOf(email)}
    </span>
  );
}
