/**
 * Synchronous "is someone signed in?" flag for UI hints in components that cannot use the auth
 * context (e.g. low-level UI primitives). Kept in sync by AuthProvider (src/hooks/useAuth.tsx).
 * Never use it for authorisation: the database enforces access with RLS.
 */
let signedIn = false;

export function setSignedInHint(value: boolean): void {
  signedIn = value;
}

export function isSignedInHint(): boolean {
  return signedIn;
}
