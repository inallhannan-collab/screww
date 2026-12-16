import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { AuthRetryableFetchError } from "@supabase/supabase-js";

/**
 * Reloading the app with a saved sign-in whose access token has expired: supabase-js must renew it
 * over the network. On a weak connection that fails for a moment, and the app used to treat it as
 * "signed out" and jump to the sign-in page.
 */
const getSession = vi.fn();
const hasStoredSession = vi.fn();
const signOut = vi.fn(async (_options?: { scope?: string }) => ({ error: null }));
const roleResults: Array<{ data: unknown; error: unknown }> = [];
let authListener: ((event: string, session: unknown) => void) | null = null;

function query(result: { data: unknown; error: unknown }) {
  const q = {
    select: () => q,
    eq: () => q,
    maybeSingle: () => Promise.resolve(result),
    then: (ok: (v: unknown) => unknown, fail?: (e: unknown) => unknown) => Promise.resolve(result).then(ok, fail),
  };
  return q;
}

vi.mock("@/integrations/supabase/client", () => ({
  hasStoredSession: () => hasStoredSession(),
  supabase: {
    auth: {
      getSession: () => getSession(),
      onAuthStateChange: (cb: (event: string, session: unknown) => void) => {
        authListener = cb;
        return { data: { subscription: { unsubscribe: () => {} } } };
      },
      getUser: vi.fn(),
      signOut: (options?: { scope?: string }) => signOut(options),
      updateUser: vi.fn(),
    },
    from: (table: string) =>
      table === "user_roles" ? query(roleResults.shift() ?? { data: [], error: null }) : query({ data: null, error: null }),
  },
}));
vi.mock("@/components/AuthModal", () => ({ AuthModal: () => null }));
vi.mock("@/lib/push", () => ({ stopPush: vi.fn(async () => {}) }));

import { AuthProvider, useAuth } from "@/hooks/useAuth";

const session = { user: { id: "11111111-1111-4111-8111-111111111111" }, access_token: "a", refresh_token: "r" };
const networkDown = { data: { session: null }, error: new AuthRetryableFetchError("Failed to fetch", 0) };

function Probe() {
  const { user, role, loading } = useAuth();
  return <div data-testid="state">{loading ? "loading" : `${user ? "signed-in" : "signed-out"}:${role ?? "none"}`}</div>;
}

const state = () => screen.getByTestId("state").textContent;

describe("restoring the sign-in on reload", () => {
  beforeEach(() => {
    getSession.mockReset();
    hasStoredSession.mockReset();
    roleResults.length = 0;
    authListener = null;
  });
  afterEach(cleanup);

  it("keeps a saved sign-in through a network failure instead of signing the user out", async () => {
    hasStoredSession.mockResolvedValue(true);
    getSession.mockResolvedValueOnce(networkDown).mockResolvedValueOnce({ data: { session }, error: null });
    roleResults.push({ data: [{ role: "contractor" }], error: null });

    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>
    );
    // supabase-js reports the failed renewal as "no session" at start-up: must be ignored.
    act(() => authListener?.("INITIAL_SESSION", null));
    await new Promise((r) => setTimeout(r, 300));
    expect(state()).toBe("loading");

    await waitFor(() => expect(state()).toBe("signed-in:contractor"), { timeout: 3000 });
    expect(getSession).toHaveBeenCalledTimes(2);
  });

  it("finishes at once when the connection comes back", async () => {
    hasStoredSession.mockResolvedValue(true);
    getSession.mockResolvedValueOnce(networkDown).mockResolvedValueOnce({ data: { session }, error: null });

    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>
    );
    await waitFor(() => expect(getSession).toHaveBeenCalledTimes(1));
    act(() => {
      window.dispatchEvent(new Event("online"));
    });
    await waitFor(() => expect(state()).toBe("signed-in:homeowner"), { timeout: 500 });
  });

  it("is signed out straight away when nothing is saved on the device", async () => {
    hasStoredSession.mockResolvedValue(false);
    getSession.mockResolvedValue({ data: { session: null }, error: null });

    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>
    );
    await waitFor(() => expect(state()).toBe("signed-out:none"));
    expect(getSession).toHaveBeenCalledTimes(1);
  });

  it("retries a failed role lookup instead of showing a contractor the homeowner app", async () => {
    hasStoredSession.mockResolvedValue(true);
    getSession.mockResolvedValue({ data: { session }, error: null });
    roleResults.push({ data: null, error: { message: "Failed to fetch" } }, { data: [{ role: "contractor" }], error: null });

    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>
    );
    await waitFor(() => expect(state()).toBe("signed-in:contractor"), { timeout: 3000 });
  });
});

describe("signing out", () => {
  afterEach(cleanup);

  function SignOutButton() {
    const { user, signOut: doSignOut } = useAuth();
    return (
      <button onClick={() => void doSignOut()}>{user ? "signed-in" : "signed-out"}</button>
    );
  }

  it("signs out this device only, so the person's other phones and browsers stay signed in", async () => {
    signOut.mockClear();
    hasStoredSession.mockResolvedValue(true);
    getSession.mockResolvedValue({ data: { session }, error: null });

    render(
      <AuthProvider>
        <SignOutButton />
      </AuthProvider>
    );
    const button = await screen.findByText("signed-in");
    await act(async () => {
      button.click();
    });
    await waitFor(() => expect(screen.getByRole("button").textContent).toBe("signed-out"));
    expect(signOut).toHaveBeenCalledTimes(1);
    expect(signOut).toHaveBeenCalledWith({ scope: "local" });
  });
});
