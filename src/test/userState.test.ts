import { describe, it, expect, vi, beforeEach } from "vitest";
import type { User } from "@supabase/supabase-js";

const { rpc, del } = vi.hoisted(() => ({
  rpc: vi.fn(),
  del: { eq: vi.fn(), in: vi.fn() },
}));

vi.mock("@/integrations/supabase/client", () => {
  const deleteChain = {
    eq: (...args: unknown[]) => {
      del.eq(...args);
      return deleteChain;
    },
    in: (...args: unknown[]) => {
      del.in(...args);
      return Promise.resolve({ error: null });
    },
  };
  return {
    supabase: {
      rpc,
      from: () => ({ delete: () => deleteChain }),
    },
  };
});
vi.mock("@capacitor/core", () => ({ Capacitor: { isNativePlatform: () => false, getPlatform: () => "web" } }));

import { isContractorAccount } from "@/lib/roles";
import { compareVersions } from "@/lib/version";
import { safePushLink } from "@/lib/push";
import { toSnapshot, type SavedFeedPost } from "@/services/savedPostsService";
import { toggleSaveContractor, getSavedContractors } from "@/services/savedContractorsService";

const user = (meta: Record<string, unknown> = {}) => ({ id: "u1", user_metadata: meta }) as unknown as User;

describe("isContractorAccount", () => {
  it("uses the database role once it is known, ignoring editable metadata", () => {
    expect(isContractorAccount(user({ role: "contractor" }), "homeowner")).toBe(false);
    expect(isContractorAccount(user({ role: "homeowner" }), "contractor")).toBe(true);
  });
  it("falls back to the sign-up hint only while the role is loading", () => {
    expect(isContractorAccount(user({ role: "contractor" }), null)).toBe(true);
    expect(isContractorAccount(user({}), null)).toBe(false);
    expect(isContractorAccount(null, "contractor")).toBe(false);
  });
});

describe("compareVersions", () => {
  it("compares dotted versions numerically", () => {
    expect(compareVersions("1.0.9", "1.0.10")).toBe(-1);
    expect(compareVersions("1.2.0", "1.2")).toBe(0);
    expect(compareVersions("2.0.0", "1.9.9")).toBe(1);
  });
});

describe("safePushLink", () => {
  it("allows only in-app paths", () => {
    expect(safePushLink("/projects?tab=browse")).toBe("/projects?tab=browse");
    expect(safePushLink("https://evil.example")).toBeNull();
    expect(safePushLink("//evil.example")).toBeNull();
    expect(safePushLink("/\\evil.example")).toBeNull();
    expect(safePushLink("/a b")).toBeNull();
    expect(safePushLink(undefined)).toBeNull();
  });
});

describe("saved post snapshot", () => {
  it("drops inline files and bounds the text", () => {
    const snap = toSnapshot({
      id: "p1",
      contractorId: "c1",
      contractorName: "Asha Interiors",
      contractorAvatar: "data:image/png;base64,AAAA",
      content: "x".repeat(5000),
      media: [
        { type: "image", url: "data:image/jpeg;base64,AAAA" },
        { type: "image", url: "https://cdn.example/a.webp" },
      ],
      savedAt: "2026-12-10T00:00:00Z",
    } as SavedFeedPost);
    expect(snap.contractorAvatar).toBe("");
    expect(snap.content.length).toBe(2000);
    expect(snap.media).toEqual([{ type: "image", url: "https://cdn.example/a.webp" }]);
  });
});

describe("saved contractors", () => {
  const cp = "11111111-1111-4111-8111-111111111111";
  const cpUser = "22222222-2222-4222-8222-222222222222";

  beforeEach(() => {
    localStorage.clear();
    rpc.mockReset().mockResolvedValue({ data: { follows: 1 }, error: null });
    del.eq.mockReset();
    del.in.mockReset();
  });

  it("updates the screen first, then follows on the server", async () => {
    const now = toggleSaveContractor({ id: cp, userId: cpUser, name: "R K Builders" }, "me");
    expect(now).toBe(true);
    expect(getSavedContractors("me").map((c) => c.id)).toEqual([cp]);
    await Promise.resolve();
    expect(rpc).toHaveBeenCalledWith("import_local_user_state", { _contractor_ids: [cp, cpUser] });
  });

  it("unfollow deletes only the caller's row", async () => {
    toggleSaveContractor({ id: cp, name: "R K Builders" }, "me");
    const now = toggleSaveContractor({ id: cp, name: "R K Builders" }, "me");
    expect(now).toBe(false);
    expect(getSavedContractors("me")).toEqual([]);
    await Promise.resolve();
    expect(del.eq).toHaveBeenCalledWith("follower_id", "me");
    expect(del.in).toHaveBeenCalledWith("contractor_id", [cp]);
  });

  it("guests keep a device-only list and never call the server", async () => {
    toggleSaveContractor({ id: cp, name: "R K Builders" }, undefined);
    await Promise.resolve();
    expect(rpc).not.toHaveBeenCalled();
    expect(getSavedContractors(undefined).length).toBe(1);
  });
});
