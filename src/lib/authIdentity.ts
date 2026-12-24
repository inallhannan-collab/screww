/**
 * supabase-js announces SIGNED_IN again every time the tab or the app comes back to the foreground,
 * with a freshly parsed copy of the same session. Storing that copy as the new `user` made every
 * effect that depends on `user` run again, so the feed, projects, contractors and notifications were
 * all fetched anew on each return. These helpers keep the object that is already in state while
 * nothing about it has changed. A real change (profile edit, new token) still replaces it.
 */
import type { AuthUser as User, AuthSession as Session } from "@supabase/supabase-js";

export function keepIfSameUser(prev: User | null, next: User | null): User | null {
  if (prev === next) return prev;
  if (!prev || !next) return next;
  if (prev.id !== next.id) return next;
  return JSON.stringify(prev) === JSON.stringify(next) ? prev : next;
}

export function keepIfSameSession(prev: Session | null, next: Session | null): Session | null {
  if (prev === next) return prev;
  if (!prev || !next) return next;
  const sameTokens =
    prev.access_token === next.access_token &&
    prev.refresh_token === next.refresh_token &&
    prev.expires_at === next.expires_at;
  return sameTokens && keepIfSameUser(prev.user, next.user) === prev.user ? prev : next;
}
