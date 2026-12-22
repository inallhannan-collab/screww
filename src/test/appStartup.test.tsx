import { act, render, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  auth: { user: null as { id: string; user_metadata: Record<string, string> } | null, role: null as string | null, loading: true },
  maybeSingle: vi.fn(),
}));

vi.mock("@/hooks/useAuth", () => ({
  AuthProvider: ({ children }: { children: ReactNode }) => children,
  useAuth: () => mocks.auth,
}));
vi.mock("@/context/SwipeNavigationContext", () => ({
  SwipeNavigationProvider: ({ children }: { children: ReactNode }) => children,
}));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { from: () => ({ select: () => ({ eq: () => ({ maybeSingle: mocks.maybeSingle }) }) }) },
}));
vi.mock("@/components/ScrollToTop", () => ({ default: () => null }));
vi.mock("@/components/PullToRefresh", () => ({ default: () => null }));
vi.mock("@/components/MobileAppBridge", () => ({ MobileAppBridge: () => null }));
vi.mock("@/components/NativeAppServices", () => ({ NativeAppServices: () => null }));
vi.mock("@/components/SEOManager", () => ({ SEOManager: () => null }));
vi.mock("@/services/userStateSync", () => ({ UserStateSync: () => null }));
vi.mock("@/pages/Index.tsx", () => ({ default: () => null }));
vi.mock("@/pages/Auth.tsx", () => ({ default: () => null }));
vi.mock("@/pages/Contractors.tsx", () => ({ default: () => null }));
vi.mock("@/pages/Feed.tsx", () => ({ default: () => null }));

import App from "@/App";

describe("app startup", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    window.history.replaceState({}, "", "/");
    mocks.auth.user = null;
    mocks.auth.role = null;
    mocks.auth.loading = true;
    mocks.maybeSingle.mockReset();
  });

  it("removes obsolete shared profile keys without deleting unrelated session or draft data", () => {
    localStorage.setItem("screww_contractor_profile", "old shared profile");
    localStorage.setItem("screww_onboarding_completed", "true");
    localStorage.setItem("sb-test-auth-token", "valid-session-containing-dfg");
    localStorage.setItem("draft", "legitimate content containing dfg");

    render(<App />);

    expect(localStorage.getItem("screww_contractor_profile")).toBeNull();
    expect(localStorage.getItem("screww_onboarding_completed")).toBeNull();
    expect(localStorage.getItem("sb-test-auth-token")).toBe("valid-session-containing-dfg");
    expect(localStorage.getItem("draft")).toBe("legitimate content containing dfg");
  });

  it("does not redirect a contractor after an outdated onboarding lookup finishes", async () => {
    let finishLookup!: (value: { data: { onboarding_completed: boolean }; error: null }) => void;
    mocks.maybeSingle.mockReturnValue(new Promise((resolve) => { finishLookup = resolve; }));
    mocks.auth.user = { id: "contractor-test", user_metadata: {} };
    mocks.auth.role = "contractor";
    mocks.auth.loading = false;
    window.history.replaceState({}, "", "/contractors");

    render(<App />);
    expect(mocks.maybeSingle).toHaveBeenCalledOnce();

    act(() => {
      window.history.pushState({}, "", "/feed");
      window.dispatchEvent(new PopStateEvent("popstate"));
    });
    await act(async () => finishLookup({ data: { onboarding_completed: false }, error: null }));

    expect(window.location.pathname).toBe("/feed");
  });

  it("still redirects a contractor when the current onboarding lookup says it is incomplete", async () => {
    mocks.maybeSingle.mockResolvedValue({ data: { onboarding_completed: false }, error: null });
    mocks.auth.user = { id: "contractor-test", user_metadata: {} };
    mocks.auth.role = "contractor";
    mocks.auth.loading = false;
    window.history.replaceState({}, "", "/contractors");

    render(<App />);

    await waitFor(() => expect(window.location.pathname).toBe("/onboarding"));
    expect(localStorage.getItem("screww_onboarding_completed_contractor-test")).toBe("false");
  });
});
