/**
 * The navbar mounts the notification bell twice (desktop and mobile). supabase-js returns the same
 * channel for the same name and refuses new postgres_changes listeners after subscribe(), so the
 * second bell used to lose its live updates. Both now share one subscription.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

const channels = new Map<string, { on: ReturnType<typeof vi.fn>; subscribe: ReturnType<typeof vi.fn>; handler?: () => void; subscribed: boolean }>();
const removeChannel = vi.fn(async () => "ok");

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    channel: (name: string) => {
      const existing = channels.get(name);
      if (existing) return existing; // same name -> same channel, as in supabase-js
      const ch: any = { subscribed: false };
      ch.on = vi.fn((_type: string, _filter: unknown, cb: () => void) => {
        if (ch.subscribed) throw new Error("cannot add `postgres_changes` callbacks after `subscribe()`.");
        ch.handler = cb;
        return ch;
      });
      ch.subscribe = vi.fn(() => {
        ch.subscribed = true;
        return ch;
      });
      channels.set(name, ch);
      return ch;
    },
    removeChannel: (...a: unknown[]) => removeChannel(...(a as [])),
  },
}));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: null }) }));
vi.mock("sonner", () => ({ toast: vi.fn() }));
vi.mock("@/services/notificationService", () => ({
  fetchUserNotifications: vi.fn(),
  getCachedUserNotifications: vi.fn(() => []),
  markNotificationAsRead: vi.fn(),
  markAllNotificationsAsRead: vi.fn(),
  deleteNotification: vi.fn(),
  clearAllNotifications: vi.fn(),
  stripEmojisAndSymbols: (s: string) => s,
}));

const { listenToNotificationChanges } = await import("@/hooks/useNotifications");
const USER = "11111111-1111-4111-8111-111111111111";

describe("listenToNotificationChanges", () => {
  beforeEach(() => {
    channels.clear();
    removeChannel.mockClear();
  });

  it("lets two bells listen without a second subscription, and tells both about a change", () => {
    const a = vi.fn();
    const b = vi.fn();
    const stopA = listenToNotificationChanges(USER, a);
    const stopB = listenToNotificationChanges(USER, b); // used to throw "cannot add postgres_changes callbacks"
    const ch = channels.get(`notifications_realtime_${USER}`)!;
    expect(ch.on).toHaveBeenCalledTimes(1);
    expect(ch.subscribe).toHaveBeenCalledTimes(1);
    ch.handler!();
    expect(a).toHaveBeenCalledTimes(1);
    expect(b).toHaveBeenCalledTimes(1);
    stopA();
    stopB();
  });

  it("keeps the subscription until the last bell leaves", () => {
    const a = vi.fn();
    const b = vi.fn();
    const stopA = listenToNotificationChanges(USER, a);
    const stopB = listenToNotificationChanges(USER, b);
    stopA();
    expect(removeChannel).not.toHaveBeenCalled();
    channels.get(`notifications_realtime_${USER}`)!.handler!();
    expect(a).not.toHaveBeenCalled();
    expect(b).toHaveBeenCalledTimes(1);
    stopB();
    expect(removeChannel).toHaveBeenCalledTimes(1);
  });

  it("subscribes again after everyone has left", () => {
    listenToNotificationChanges(USER, vi.fn())();
    channels.clear();
    listenToNotificationChanges(USER, vi.fn());
    expect(channels.get(`notifications_realtime_${USER}`)!.subscribe).toHaveBeenCalledTimes(1);
  });
});
