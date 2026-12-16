import { beforeEach, describe, expect, it, vi } from "vitest";

type Result = { data: unknown; error: unknown };

const { auth, tables } = vi.hoisted(() => ({
  auth: { getUser: vi.fn(), getSession: vi.fn() },
  tables: { user_roles: [] as Result[], contractor_profiles: [] as Result[] },
}));

/** Each query on a table answers with the next queued result. */
function from(table: "user_roles" | "contractor_profiles") {
  const next = () => Promise.resolve(tables[table].shift() ?? { data: null, error: null });
  const builder = {
    select: () => builder,
    eq: () => (table === "user_roles" ? next() : builder),
    maybeSingle: () => next(),
  };
  return builder;
}

vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth, from } }));

import { resolvePostLoginPath } from "@/features/auth/postLogin";

const USER = { id: "00000000-0000-4000-8000-000000000001" };
const ok = (data: unknown): Result => ({ data, error: null });
const failed: Result = { data: null, error: { message: "TypeError: Failed to fetch" } };

beforeEach(() => {
  vi.clearAllMocks();
  tables.user_roles = [];
  tables.contractor_profiles = [];
  auth.getUser.mockResolvedValue({ data: { user: USER }, error: null });
  auth.getSession.mockResolvedValue({ data: { session: { user: USER } }, error: null });
});

describe("resolvePostLoginPath", () => {
  it("sends a contractor who finished onboarding to the dashboard", async () => {
    tables.user_roles = [ok([{ role: "contractor" }])];
    tables.contractor_profiles = [ok({ onboarding_completed: true })];
    expect(await resolvePostLoginPath()).toBe("/dashboard");
  });

  it("uses the saved session when the user check itself fails (weak network, busy lock)", async () => {
    auth.getUser.mockRejectedValue(new Error('Lock "lock:sb-auth-token" was released because another request stole it'));
    tables.user_roles = [ok([])];
    tables.contractor_profiles = [ok({ onboarding_completed: false })];
    expect(await resolvePostLoginPath()).toBe("/onboarding");
  });

  it("goes back to sign-in when the server says the sign-in is not valid", async () => {
    auth.getUser.mockResolvedValue({ data: { user: null }, error: { status: 403, message: "User not found" } });
    expect(await resolvePostLoginPath()).toBe("/auth");
    expect(auth.getSession).not.toHaveBeenCalled();
  });

  it("retries a failed role lookup instead of sending a contractor home", async () => {
    tables.user_roles = [failed, ok([{ role: "contractor" }])];
    tables.contractor_profiles = [ok(null), ok({ onboarding_completed: true })];
    expect(await resolvePostLoginPath()).toBe("/dashboard");
  });

  it("always lands somewhere, even when every lookup fails", async () => {
    tables.user_roles = [failed, failed, failed];
    tables.contractor_profiles = [failed, failed, failed];
    expect(await resolvePostLoginPath("/feed")).toBe("/feed");
  }, 10000);
});
