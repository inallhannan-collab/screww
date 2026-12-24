import { describe, it, expect } from "vitest";
import type { AuthUser, AuthSession } from "@supabase/supabase-js";
import { keepIfSameSession, keepIfSameUser } from "@/lib/authIdentity";

const user = (over: Record<string, unknown> = {}) =>
  ({
    id: "11111111-1111-4111-8111-111111111111",
    aud: "authenticated",
    role: "authenticated",
    updated_at: "2026-12-01T10:00:00Z",
    user_metadata: { full_name: "Test Person" },
    app_metadata: {},
    created_at: "2026-11-01T10:00:00Z",
    ...over,
  }) as unknown as AuthUser;

const session = (u: AuthUser, over: Record<string, unknown> = {}) =>
  ({ access_token: "a1", refresh_token: "r1", expires_at: 2000000000, expires_in: 3600, token_type: "bearer", user: u, ...over }) as unknown as AuthSession;

describe("keepIfSameUser", () => {
  it("keeps the object already in state when supabase-js sends a fresh copy of the same user", () => {
    const prev = user();
    const copy = JSON.parse(JSON.stringify(prev)) as AuthUser; // what a re-announced SIGNED_IN carries
    expect(copy).not.toBe(prev);
    expect(keepIfSameUser(prev, copy)).toBe(prev);
  });

  it("takes the new object when something about the user changed", () => {
    const prev = user();
    const edited = user({ updated_at: "2026-12-02T10:00:00Z", user_metadata: { full_name: "New Name" } });
    expect(keepIfSameUser(prev, edited)).toBe(edited);
  });

  it("takes the new object for a different person, and handles signing in and out", () => {
    const prev = user();
    const other = user({ id: "22222222-2222-4222-8222-222222222222" });
    expect(keepIfSameUser(prev, other)).toBe(other);
    expect(keepIfSameUser(null, prev)).toBe(prev);
    expect(keepIfSameUser(prev, null)).toBeNull();
    expect(keepIfSameUser(null, null)).toBeNull();
  });
});

describe("keepIfSameSession", () => {
  it("keeps the session when only a fresh copy arrives", () => {
    const prev = session(user());
    const copy = JSON.parse(JSON.stringify(prev)) as AuthSession;
    expect(keepIfSameSession(prev, copy)).toBe(prev);
  });

  it("takes the new session when the token was renewed", () => {
    const prev = session(user());
    const renewed = session(user(), { access_token: "a2", expires_at: 2000003600 });
    expect(keepIfSameSession(prev, renewed)).toBe(renewed);
  });

  it("handles signing in and out", () => {
    const s = session(user());
    expect(keepIfSameSession(null, s)).toBe(s);
    expect(keepIfSameSession(s, null)).toBeNull();
  });
});
