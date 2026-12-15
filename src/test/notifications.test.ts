/**
 * Notification delivery bugs found by the contractor <-> homeowner bot run:
 * - every notification to a professional was stored twice (once per id: account and profile);
 * - each toast showed up to 4 times (two bell components x two delivery paths);
 * - the shared realtime channel carried names and phone numbers to anyone listening.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

const USER = "11111111-1111-4111-8111-111111111111";
const PROFILE = "22222222-2222-4222-8222-222222222222";

const rpc = vi.fn();
const send = vi.fn(async () => "ok");

vi.mock("@/integrations/supabase/client", () => {
  const chain: Record<string, unknown> = {};
  for (const m of ["select", "or", "eq", "in", "order"]) chain[m] = () => chain;
  chain.maybeSingle = async () => ({ data: { id: PROFILE, user_id: USER }, error: null });
  return {
    supabase: {
      from: () => chain,
      rpc: (...args: unknown[]) => rpc(...args),
      channel: () => ({ subscribe: vi.fn(), on: vi.fn(), send }),
    },
  };
});
vi.mock("@/hooks/useAuth", () => ({
  isValidUUID: (s: unknown) => typeof s === "string" && /^[0-9a-f-]{36}$/i.test(s),
  useAuth: () => ({ user: null }),
}));

const { createNotification } = await import("@/services/notificationService");
const { claimNotificationToast } = await import("@/hooks/useNotifications");

describe("createNotification", () => {
  beforeEach(() => {
    rpc.mockReset();
    send.mockClear();
    localStorage.clear();
  });

  it("stores one row for a professional, though they have two ids", async () => {
    rpc.mockResolvedValue({ data: "row-1", error: null });
    await createNotification({
      userId: USER,
      type: "post_like",
      title: "Someone liked your post",
      message: "Someone liked your post",
      data: { contractorId: PROFILE, contractorUserId: USER },
    });
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(rpc.mock.calls[0][1]).toMatchObject({ _target: USER });
  });

  it("tries the next id only when the first is refused", async () => {
    rpc.mockResolvedValueOnce({ data: null, error: { message: "Not allowed" } }).mockResolvedValueOnce({ data: "row-2", error: null });
    await createNotification({ userId: USER, type: "general", title: "t", message: "m" });
    expect(rpc).toHaveBeenCalledTimes(2);
  });

  it("links the saved row to the cached copy (data.client_id)", async () => {
    rpc.mockResolvedValue({ data: "row-1", error: null });
    const n = await createNotification({ userId: USER, type: "general", title: "t", message: "m" });
    expect((rpc.mock.calls[0][1] as { _data: { client_id: string } })._data.client_id).toBe(n.id);
  });

  it("sends other devices only an id and the recipient, never names or phone numbers", async () => {
    rpc.mockResolvedValue({ data: "row-1", error: null });
    await createNotification({
      userId: USER,
      type: "new_request",
      title: "Callback Request from Hari Prasad",
      message: "Hari Prasad requested a callback at +91 9000000003",
      data: { customerPhone: "9000000003" },
    });
    expect(send).toHaveBeenCalledTimes(1);
    const payload = (send.mock.calls[0] as unknown as [{ payload: Record<string, unknown> }])[0].payload;
    expect(Object.keys(payload).sort()).toEqual(["id", "ping", "targets"]);
    expect(JSON.stringify(payload)).not.toMatch(/Hari|9000000003/);
    expect(payload.targets).toEqual(expect.arrayContaining([USER, PROFILE]));
  });

  it("sends no ping when nothing was saved", async () => {
    rpc.mockResolvedValue({ data: null, error: { message: "Not allowed" } });
    await createNotification({ userId: USER, type: "general", title: "t", message: "m" });
    expect(send).not.toHaveBeenCalled();
  });
});

describe("claimNotificationToast", () => {
  it("shows a notification once, however many paths deliver it", () => {
    expect(claimNotificationToast({ id: "notif_a_1" })).toBe(true);
    expect(claimNotificationToast({ id: "notif_a_1" })).toBe(false);
    // the saved row of the same notification (database id, client_id = cached id)
    expect(claimNotificationToast({ id: "8f6f-row", data: { client_id: "notif_a_1" } })).toBe(false);
  });

  it("still shows every separate notification (never merged by post)", () => {
    expect(claimNotificationToast({ id: "notif_b_1", data: { postId: "p1" } })).toBe(true);
    expect(claimNotificationToast({ id: "notif_b_2", data: { postId: "p1" } })).toBe(true);
  });
});
