import { useState, useEffect, useCallback, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { inAppPath } from "@/lib/siteUrl";
import { supabase } from "@/integrations/supabase/client";
import { 
  AppNotification, 
  fetchUserNotifications, 
  getCachedUserNotifications,
  markNotificationAsRead, 
  markAllNotificationsAsRead,
  deleteNotification,
  clearAllNotifications,
  stripEmojisAndSymbols
} from "@/services/notificationService";
import { toast } from "sonner";

/**
 * Notifications already shown as a toast, shared by every mounted copy of this hook (the navbar
 * renders the bell twice, for desktop and mobile) and every delivery path (this tab's event, the
 * BroadcastChannel, the realtime ping). Keyed by notification id: each event is still its own toast.
 */
const toastedNotificationKeys = new Set<string>();
export const notificationKey = (n: { id?: string; data?: Record<string, unknown> | null }): string =>
  typeof n?.data?.client_id === "string" ? n.data.client_id : String(n?.id || "");
/** Returns true the first time a notification is seen, false after. */
export function claimNotificationToast(n: { id?: string; data?: Record<string, unknown> | null }): boolean {
  const key = notificationKey(n);
  if (!key) return true;
  if (toastedNotificationKeys.has(key)) return false;
  toastedNotificationKeys.add(key);
  if (toastedNotificationKeys.size > 500) {
    const oldest = toastedNotificationKeys.values().next().value;
    if (oldest !== undefined) toastedNotificationKeys.delete(oldest);
  }
  return true;
}

/**
 * One realtime subscription to a user's notification rows, shared by every mounted copy of this
 * hook (the navbar renders the bell twice). supabase.channel(name) returns the same channel for
 * the same name, and a channel refuses new postgres_changes listeners once subscribed, so a second
 * copy cannot add its own: copies register a callback here instead, and the channel is removed
 * only when the last one leaves. Returns the function that stops listening.
 */
const notificationChangeListeners = new Map<string, { channel: unknown; callbacks: Set<() => void> }>();
export function listenToNotificationChanges(userId: string, onChange: () => void): () => void {
  let entry = notificationChangeListeners.get(userId);
  if (!entry) {
    const callbacks = new Set<() => void>();
    const channel = supabase
      .channel(`notifications_realtime_${userId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "notifications", filter: `user_id=eq.${userId}` },
        () => callbacks.forEach((cb) => cb())
      )
      .subscribe();
    entry = { channel, callbacks };
    notificationChangeListeners.set(userId, entry);
  }
  entry.callbacks.add(onChange);
  return () => {
    const current = notificationChangeListeners.get(userId);
    if (!current) return;
    current.callbacks.delete(onChange);
    if (current.callbacks.size === 0) {
      notificationChangeListeners.delete(userId);
      try {
        void supabase.removeChannel(current.channel as Parameters<typeof supabase.removeChannel>[0]);
      } catch { /* already closed */ }
    }
  };
}

/**
 * Every bell on the page (desktop, mobile, the notifications page) refreshes when the tab comes back,
 * and the browser fires both "focus" and "visibilitychange" for that. Fetches that start within a
 * moment of each other share one request instead of asking the database four times over.
 */
const SHARE_WINDOW_MS = 300;
const recentFetches = new Map<string, { at: number; promise: Promise<AppNotification[]> }>();
export function fetchNotificationsShared(userId: string): Promise<AppNotification[]> {
  const recent = recentFetches.get(userId);
  if (recent && Date.now() - recent.at < SHARE_WINDOW_MS) return recent.promise;
  const promise: Promise<AppNotification[]> = fetchUserNotifications(userId).finally(() => {
    if (recentFetches.get(userId)?.promise === promise) recentFetches.delete(userId);
  });
  recentFetches.set(userId, { at: Date.now(), promise });
  return promise;
}

export function useNotifications() {
  const { user } = useAuth();
  const userId = user?.id;
  // "View post" and similar buttons on a toast move within the app. Setting window.location.href
  // reloaded the whole page (and the whole Android WebView) for every tap.
  const navigate = useNavigate();
  const navigateRef = useRef(navigate);
  navigateRef.current = navigate;
  const [notifications, setNotifications] = useState<AppNotification[]>(() => {
    if (typeof window === "undefined") return [];
    try {
      const uid = user?.id;
      return uid ? getCachedUserNotifications(uid) : [];
    } catch {
      return [];
    }
  });
  const [loading, setLoading] = useState(notifications.length === 0);

  // Sync from cache if user ID becomes available after initial render
  useEffect(() => {
    if (user?.id) {
      const cached = getCachedUserNotifications(user.id);
      if (cached.length > 0) {
        setNotifications((prev) => (prev.length === 0 ? cached : prev));
        setLoading(false);
      }
    }
  }, [user?.id]);

  // Depends on the person's id, not the user object: a new copy of the same user must not restart
  // the subscriptions and fetches below.
  const refreshNotifications = useCallback(async () => {
    if (!userId) {
      setNotifications([]);
      setLoading(false);
      return;
    }

    try {
      const cached = getCachedUserNotifications(userId);
      if (cached.length > 0) {
        setNotifications((prev) => (prev.length === 0 ? cached : prev));
      }

      const data = await fetchNotificationsShared(userId);
      setNotifications(data);
    } catch (err) {
      console.error("Error loading notifications:", err);
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    refreshNotifications();

    // Resolve contractor profile id if current user is a contractor
    let contractorProfId: string | null = null;
    try {
      const localProf = localStorage.getItem(`screww_contractor_profile_${user?.id}`);
      if (localProf) {
        const parsed = JSON.parse(localProf);
        if (parsed?.id) contractorProfId = parsed.id;
      }
    } catch { /* ignore */ }

    const isNotificationForMe = (notif: any): boolean => {
      if (!notif || !user?.id) return false;
      const myIds = new Set<string>([user.id]);
      if (contractorProfId) myIds.add(contractorProfId);

      // Only the recipient. data.contractorId / data.targets can name the person who acted (the
      // professional who showed interest in a job), who then saw the homeowner's toast.
      if (myIds.has(notif.user_id)) return true;
      if (notif.data?.target_user_id && myIds.has(notif.data.target_user_id)) return true;
      return false;
    };

    const handleIncomingNotification = (notif: any) => {
      if (!notif) return;
      if (!isNotificationForMe(notif)) return;

      // Optimistically append new notification to state immediately
      if (notif.id && !notif.action) {
        setNotifications((prev) => {
          if (prev.some((n) => notificationKey(n) === notificationKey(notif))) return prev;
          return [notif, ...prev];
        });
      }

      refreshNotifications();

      // One toast per notification, however many paths and hook copies deliver it.
      if (notif.action || !claimNotificationToast(notif)) return;

      // Only paths inside Screww; anything else leaves the button doing nothing.
      const goToLink = () => {
        const path = inAppPath(notif.link);
        if (path) navigateRef.current(path);
      };

      const title = stripEmojisAndSymbols(notif.title || "").replace(/New comment on your project/i, "New comment on your post");
      const message = stripEmojisAndSymbols(notif.message || "");

      if (notif.type === "post_comment") {
        toast.info(title || "New Comment on Your Post", {
          description: message,
          duration: 6000,
          action: notif.link
            ? {
                label: "View Post",
                onClick: () => {
                  goToLink();
                },
              }
            : undefined,
        });
      } else if (notif.type === "post_like" || notif.type === "like") {
        toast.info(title || "Post Liked", {
          description: message || "Someone liked your post.",
          duration: 5000,
          action: notif.link
            ? {
                label: "View Post",
                onClick: () => {
                  goToLink();
                },
              }
            : undefined,
        });
      } else if (notif.type === "proposal_accepted") {
        toast.success(title || "Contract Awarded / Accepted", {
          description: message,
          duration: 7000,
          action: notif.link
            ? {
                label: "Open Dashboard",
                onClick: () => {
                  goToLink();
                },
              }
            : undefined,
        });
      } else if (notif.type === "project_status_update") {
        const isDecline =
          notif.title?.includes("Declined") ||
          notif.title?.includes("Rejected") ||
          notif.data?.status === "rejected" ||
          notif.data?.status === "declined";

        if (isDecline) {
          toast.error(title || "Project Request Declined", {
            description: message,
            duration: 7000,
            action: notif.link
              ? {
                  label: "View Status",
                  onClick: () => {
                    goToLink();
                  },
                }
              : undefined,
          });
        } else {
          toast.success(title || "Project Status Updated", {
            description: message,
            duration: 7000,
            action: notif.link
              ? {
                  label: "View Project",
                  onClick: () => {
                    goToLink();
                  },
                }
              : undefined,
          });
        }
      } else if (notif.type === "new_inquiry" || notif.type === "new_request") {
        toast.info(title || "New Message / Request Received", {
          description: message,
          duration: 7000,
          action: notif.link
            ? {
                label: "View & Reply",
                onClick: () => {
                  goToLink();
                },
              }
            : undefined,
        });
      } else if (notif.type === "job_interest") {
        toast.info(title || "New Contractor Interest", {
          description: message,
          duration: 7000,
          action: notif.link
            ? {
                label: "View Contractor",
                onClick: () => {
                  goToLink();
                },
              }
            : undefined,
        });
      } else if (notif.type === "post_created") {
        toast.success(title || "Post Published", {
          description: message,
          duration: 5000,
          action: notif.link
            ? {
                label: "View Feed",
                onClick: () => {
                  goToLink();
                },
              }
            : undefined,
        });
      }
    };

    // 1. Listen for local immediate custom events in current window
    const handleLocalUpdate = (e: any) => {
      handleIncomingNotification(e?.detail);
    };
    window.addEventListener("screww:notification_updated", handleLocalUpdate);

    // 2. Listen on BroadcastChannel for instant cross-tab notification delivery
    let notifBroadcastChannel: BroadcastChannel | null = null;
    try {
      if (typeof window !== "undefined" && typeof BroadcastChannel !== "undefined") {
        notifBroadcastChannel = new BroadcastChannel("screww_notifications_channel");
        notifBroadcastChannel.onmessage = (event) => {
          handleIncomingNotification(event?.data);
        };
      }
    } catch { /* ignore */ }

    // Also listen for localStorage updates from other windows/tabs
    const handleStorageUpdate = (e: StorageEvent) => {
      if (e.key === "screww_app_notifications") {
        refreshNotifications();
      }
    };
    window.addEventListener("storage", handleStorageUpdate);

    // 3. Supabase Realtime Broadcast channel for instant global push notifications
    let globalBroadcastChannel: any = null;
    try {
      globalBroadcastChannel = supabase.channel("screww_live_notifications_v1", {
        config: { broadcast: { ack: false, self: false } },
      });
      // Other devices send only { ping, id, targets }: fetch the notification itself from the
      // database (only the recipient may read it), then show it.
      globalBroadcastChannel.on("broadcast", { event: "notification" }, (msg: any) => {
        const ping = msg?.payload;
        if (!ping?.ping || !user?.id || !Array.isArray(ping.targets)) return;
        const mine = ping.targets.includes(user.id) || (contractorProfId && ping.targets.includes(contractorProfId));
        if (!mine) return;
        fetchNotificationsShared(user.id)
          .then((list) => {
            setNotifications(list);
            const found = list.find((n) => notificationKey(n) === ping.id || n.id === ping.id);
            if (found) handleIncomingNotification(found);
          })
          .catch(() => {});
      });
      globalBroadcastChannel.subscribe();
    } catch (e) {
      console.warn("Could not setup global broadcast notification subscription:", e);
    }

    // 4. Realtime subscription to Supabase notifications table (postgres changes)
    let stopListening: (() => void) | null = null;
    if (user?.id) {
      try {
        stopListening = listenToNotificationChanges(user.id, () => {
          refreshNotifications();
        });
      } catch (e) {
        console.warn("Could not setup realtime notifications subscription:", e);
      }
    }

    // 5. Throttled fallback polling (30s) only when document is visible to prevent connection pool exhaustion
    const handleVisibilityOrFocus = () => {
      if (typeof document !== "undefined" && document.visibilityState === "visible") {
        refreshNotifications();
      }
    };
    window.addEventListener("focus", handleVisibilityOrFocus);
    document.addEventListener("visibilitychange", handleVisibilityOrFocus);

    const interval = setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState === "visible") {
        refreshNotifications();
      }
    }, 30000);

    return () => {
      window.removeEventListener("screww:notification_updated", handleLocalUpdate);
      window.removeEventListener("storage", handleStorageUpdate);
      window.removeEventListener("focus", handleVisibilityOrFocus);
      document.removeEventListener("visibilitychange", handleVisibilityOrFocus);
      if (notifBroadcastChannel) {
        try {
          notifBroadcastChannel.close();
        } catch { /* ignore */ }
      }
      clearInterval(interval);
      if (globalBroadcastChannel) {
        try {
          supabase.removeChannel(globalBroadcastChannel);
        } catch { /* ignore */ }
      }
      if (stopListening) stopListening();
    };
  }, [user?.id, refreshNotifications]);

  const markRead = async (id: string) => {
    setNotifications(prev =>
      prev.map(n => (n.id === id ? { ...n, is_read: true } : n))
    );
    await markNotificationAsRead(id);
  };

  const markAllRead = async () => {
    if (!user) return;
    setNotifications(prev => prev.map(n => ({ ...n, is_read: true })));
    await markAllNotificationsAsRead(user.id);
  };

  const removeNotification = async (id: string) => {
    setNotifications(prev => prev.filter(n => n.id !== id));
    await deleteNotification(id);
  };

  const clearAll = async () => {
    if (!user) return;
    setNotifications([]);
    await clearAllNotifications(user.id);
  };

  const unreadCount = notifications.filter(n => !n.is_read).length;

  return {
    notifications,
    unreadCount,
    loading,
    refreshNotifications,
    markRead,
    markAllRead,
    removeNotification,
    clearAll
  };
}
