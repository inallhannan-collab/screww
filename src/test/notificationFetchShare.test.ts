/**
 * Coming back to the tab fires "focus" and "visibilitychange", and the navbar mounts the bell twice,
 * so one return used to ask the database for the notification list four times. Requests that start
 * within a moment of each other now share one.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const fetchUserNotifications = vi.fn();

vi.mock("@/integrations/supabase/client", () => ({ supabase: { channel: vi.fn(), removeChannel: vi.fn() } }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: null }) }));
vi.mock("sonner", () => ({ toast: vi.fn() }));
vi.mock("react-router-dom", () => ({ useNavigate: () => vi.fn() }));
vi.mock("@/services/notificationService", () => ({
  fetchUserNotifications: (...a: unknown[]) => fetchUserNotifications(...a),
  getCachedUserNotifications: vi.fn(() => []),
  markNotificationAsRead: vi.fn(),
  markAllNotificationsAsRead: vi.fn(),
  deleteNotification: vi.fn(),
  clearAllNotifications: vi.fn(),
  stripEmojisAndSymbols: (s: string) => s,
}));

const { fetchNotificationsShared } = await import("@/hooks/useNotifications");
const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";

beforeEach(() => {
  vi.useFakeTimers();
  fetchUserNotifications.mockReset();
  fetchUserNotifications.mockImplementation(async (id: string) => [{ id: `n-${id}` }]);
});
afterEach(() => vi.useRealTimers());

describe("fetchNotificationsShared", () => {
  it("answers four requests made together with one database request", async () => {
    const results = await Promise.all([fetchNotificationsShared(A), fetchNotificationsShared(A), fetchNotificationsShared(A), fetchNotificationsShared(A)]);
    expect(fetchUserNotifications).toHaveBeenCalledTimes(1);
    expect(results.every((r) => r === results[0])).toBe(true);
  });

  it("does not mix up two people", async () => {
    const [a, b] = await Promise.all([fetchNotificationsShared(A), fetchNotificationsShared(B)]);
    expect(fetchUserNotifications).toHaveBeenCalledTimes(2);
    expect(a).not.toEqual(b);
  });

  it("asks again once the moment has passed, so a change you just made is never hidden by an older answer", async () => {
    await fetchNotificationsShared(A);
    await vi.advanceTimersByTimeAsync(400);
    await fetchNotificationsShared(A);
    expect(fetchUserNotifications).toHaveBeenCalledTimes(2);
  });

  it("passes a failure to everyone who was waiting, then recovers", async () => {
    fetchUserNotifications.mockRejectedValueOnce(new Error("offline"));
    const settled = await Promise.allSettled([fetchNotificationsShared(A), fetchNotificationsShared(A)]);
    expect(settled.map((s) => s.status)).toEqual(["rejected", "rejected"]);
    await vi.advanceTimersByTimeAsync(400);
    await expect(fetchNotificationsShared(A)).resolves.toEqual([{ id: `n-${A}` }]);
  });
});
