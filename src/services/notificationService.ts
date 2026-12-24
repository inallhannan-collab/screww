import { supabase } from "@/integrations/supabase/client";
import { getNowIST } from "@/lib/timeUtils";

export interface AppNotification {
  id: string;
  user_id: string;
  type: "proposal_accepted" | "project_status_update" | "quote_update" | "profile_view" | "new_request" | "new_inquiry" | "job_interest" | "like" | "post_like" | "post_comment" | "general" | "review" | "review_updated" | "post_created";
  title: string;
  message: string;
  link?: string;
  data?: Record<string, any>;
  is_read: boolean;
  created_at: string;
}

export interface ProfileViewRecord {
  id: string;
  target_id: string;
  target_type: "contractor" | "supplier";
  target_user_id?: string;
  viewer_id?: string | null;
  viewer_name: string;
  viewer_role: string;
  viewer_location?: string;
  created_at: string;
}

const LOCAL_NOTIFICATIONS_KEY = "screww_app_notifications";
const LOCAL_PROFILE_VIEWS_KEY = "screww_profile_views";
const LAST_VIEW_KEY = "screww_last_view_logged";

import { isValidUUID } from "@/hooks/useAuth";

// Helper for local storage notifications fallback & offline caching
const getLocalNotifications = (): AppNotification[] => {
  try {
    const raw = localStorage.getItem(LOCAL_NOTIFICATIONS_KEY);
    if (!raw) return [];
    const list: AppNotification[] = JSON.parse(raw);
    const cleaned = list
      .filter(n => {
        if (n.id.startsWith("welcome_") || n.title?.includes("Notifications Ready")) {
          return false;
        }
        if (n.type === "job_interest" && n.data?.contractorId && (n.user_id === n.data.contractorId || (n.data.targets && n.data.targets.includes(n.data.contractorId) && n.user_id === n.data.contractorId))) {
          return false;
        }
        return true;
      })
      .map(n => {
        if ((n.type === "like" || n.type === "post_like") && n.message) {
          return {
            ...n,
            message: n.message.replace(/^.+?\s+liked your post/i, "Someone liked your post"),
          };
        }
        return n;
      });

    const cleanedStr = JSON.stringify(cleaned);
    if (cleanedStr !== raw) {
      localStorage.setItem(LOCAL_NOTIFICATIONS_KEY, cleanedStr);
    }
    return cleaned;
  } catch {
    return [];
  }
};

const saveLocalNotification = (notif: AppNotification) => {
  try {
    const list = getLocalNotifications();
    const existingIndex = list.findIndex(n => n.id === notif.id);
    if (existingIndex >= 0) {
      list[existingIndex] = notif;
    } else {
      list.unshift(notif);
    }
    localStorage.setItem(LOCAL_NOTIFICATIONS_KEY, JSON.stringify(list.slice(0, 100)));
  } catch (e) {
    console.warn("Could not cache notification locally", e);
  }
};

const NOTIFICATION_BROADCAST_CHANNEL = "screww_notifications_channel";
const NOTIFICATION_SUPABASE_CHANNEL = "screww_live_notifications_v1";

let localBroadcastChannel: BroadcastChannel | null = null;
try {
  if (typeof window !== "undefined" && typeof BroadcastChannel !== "undefined") {
    localBroadcastChannel = new BroadcastChannel(NOTIFICATION_BROADCAST_CHANNEL);
  }
} catch (e) { /* ignore */ }

let globalNotificationChannel: any = null;
const getNotificationChannel = () => {
  if (!globalNotificationChannel) {
    globalNotificationChannel = supabase.channel(NOTIFICATION_SUPABASE_CHANNEL, {
      config: {
        broadcast: { ack: false, self: false },
      },
    });
    globalNotificationChannel.subscribe();
  }
  return globalNotificationChannel;
};

/**
 * What other devices receive on the shared Supabase Realtime channel: the notification's id and
 * who it is for, never its title, message, link or data. Anyone holding the public key can listen
 * on that channel, and messages used to carry names and phone numbers. The recipient fetches the
 * notification itself from the database, where row-level security shows it only to them.
 */
export interface NotificationPing {
  ping: true;
  id: string;
  targets: string[];
}

const sendNotificationPing = (ping: NotificationPing) => {
  try {
    getNotificationChannel()
      .send({ type: "broadcast", event: "notification", payload: ping })
      .catch(() => {});
  } catch (e) { /* ignore */ }
};

/** Same-browser delivery: this tab, then the user's other tabs. Never leaves the device. */
const dispatchNotificationEvent = (detail?: any) => {
  // 1. Current tab event
  try {
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("screww:notification_updated", { detail }));
    }
  } catch (e) { /* ignore */ }

  // 2. Instant cross-tab broadcast (same machine)
  try {
    if (localBroadcastChannel && detail) {
      localBroadcastChannel.postMessage(detail);
    }
  } catch (e) { /* ignore */ }
};

const getLocalViews = (): ProfileViewRecord[] => {
  try {
    const raw = localStorage.getItem(LOCAL_PROFILE_VIEWS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
};

const saveLocalView = (view: ProfileViewRecord) => {
  try {
    const list = getLocalViews();
    list.unshift(view);
    localStorage.setItem(LOCAL_PROFILE_VIEWS_KEY, JSON.stringify(list.slice(0, 200)));
  } catch (e) {
    console.warn("Could not cache profile view locally", e);
  }
};

const READ_SET_KEY = "screww_read_notifications_v3";

const getReadIdentifiers = (): Set<string> => {
  try {
    const raw = localStorage.getItem(READ_SET_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      // Clean up: only keep valid notification IDs (starts with "notif_")
      const cleaned = parsed.filter(id => typeof id === "string" && !id.startsWith("post_") && !id.startsWith("like_"));
      return new Set(cleaned);
    }
    return new Set();
  } catch {
    return new Set();
  }
};

const saveReadIdentifier = (...identifiers: (string | undefined | null)[]) => {
  try {
    const set = getReadIdentifiers();
    identifiers.forEach((id) => {
      // Strictly only save notification IDs or base prefixes, NEVER post IDs
      if (id && typeof id === "string" && !id.startsWith("post_") && !id.startsWith("like_")) {
        set.add(id);
      }
    });
    localStorage.setItem(READ_SET_KEY, JSON.stringify(Array.from(set).slice(-500)));
  } catch { /* ignore */ }
};

/**
 * Strips all emojis, pictographs, tick marks, and checkmark symbols from notification text
 */
export function stripEmojisAndSymbols(text: string): string {
  if (!text) return "";
  return text
    // Remove all Unicode emojis and extended pictographs
    .replace(/\p{Extended_Pictographic}/gu, "")
    // Remove Unicode emojis, dingbats, misc symbols, transport, emoticons
    .replace(/[\u{1F300}-\u{1F9FF}\u{1FA00}-\u{1FAFF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{1F600}-\u{1F64F}\u{1F680}-\u{1F6FF}\u{2B50}]|\u{200D}|\u{FE0F}/gu, "")
    // Remove tick marks, checks, cross marks and symbol variants
    .replace(/[✓✔☑√✗✘✅❌❎➕➖]|️/g, "")
    // Remove corrupted leading question marks like "? " or "?? "
    .replace(/^(\?{1,3}\s*)+/, "")
    // Clean spaces
    .replace(/\s{2,}/g, " ")
    .trim();
}

/**
 * Creates and dispatches a notification strictly to the recipient
 */
export async function createNotification(params: {
  userId: string;
  type: AppNotification["type"];
  title: string;
  message: string;
  link?: string;
  data?: Record<string, any>;
}): Promise<AppNotification> {
  let cleanTitle = stripEmojisAndSymbols(params.title);
  let cleanMessage = stripEmojisAndSymbols(params.message);

  // Keep notifications short and sweet
  if (cleanTitle.length > 32) cleanTitle = cleanTitle.slice(0, 30) + "...";
  if (cleanMessage.length > 60) cleanMessage = cleanMessage.slice(0, 58) + "...";

  const targetIds = new Set<string>();
  if (params.userId) targetIds.add(params.userId);
  if (params.data?.target_user_id) targetIds.add(params.data.target_user_id);
  if (params.data?.contractorId) targetIds.add(params.data.contractorId);
  if (params.data?.contractorUserId) targetIds.add(params.data.contractorUserId);

  // Also check local storage for contractor profile mappings
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith("screww_contractor_profile_")) {
        const uid = k.replace("screww_contractor_profile_", "");
        const raw = localStorage.getItem(k);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed?.id && (targetIds.has(parsed.id) || targetIds.has(uid))) {
            targetIds.add(parsed.id);
            targetIds.add(uid);
          }
        }
      }
    }
  } catch (e) { /* ignore */ }

  // The recipient's own ids: their account id and, for a professional, their profile id.
  const recipientIds = new Set<string>(params.userId ? [params.userId] : []);

  // If recipient userId is a contractor profile ID, resolve their auth user_id (and vice versa)
  if (params.userId && isValidUUID(params.userId)) {
    try {
      const { data: prof } = await supabase
        .from("contractor_profiles")
        .select("id, user_id")
        .or(`id.eq.${params.userId},user_id.eq.${params.userId}`)
        .maybeSingle();
      if (prof?.id && prof.id === params.userId && prof?.user_id) {
        targetIds.add(prof.user_id);
        recipientIds.add(prof.user_id);
      }
      if (prof?.user_id && prof.user_id === params.userId && prof?.id) {
        targetIds.add(prof.id);
        recipientIds.add(prof.id);
      }
    } catch (e) { /* ignore */ }
  }

  const newNotif: AppNotification = {
    id: "notif_" + Math.random().toString(36).substring(2) + "_" + Date.now(),
    user_id: params.userId,
    type: params.type,
    title: cleanTitle,
    message: cleanMessage,
    link: params.link || "",
    data: {
      ...(params.data || {}),
      targets: Array.from(targetIds)
    },
    is_read: false,
    created_at: getNowIST()
  };

  // Cache locally strictly under recipient target IDs
  saveLocalNotification(newNotif);

  targetIds.forEach(id => {
    if (id !== params.userId) {
      saveLocalNotification({
        ...newNotif,
        id: `${newNotif.id}_${id}`,
        user_id: id
      });
    }
  });

  dispatchNotificationEvent(newNotif);

  // Save ONE row. targetIds holds several ids for the same person (account id and professional
  // profile id), and create_notification() resolves a profile id to its owner, so one row per id
  // stored every notification two times. Try the recipient's own id first, the others only if
  // it is refused. client_id ties the row to the copy cached in this browser (see addDeduped).
  try {
    // Only the recipient's own ids: targetIds also holds people merely named in data (for a
    // job_interest that is the professional who showed interest), who must never get the row.
    const candidates = [params.userId, ...Array.from(recipientIds)].filter(
      (id, i, all) => isValidUUID(id) && all.indexOf(id) === i
    );
    for (const tId of candidates) {
      let savedId: string | null = null;
      try {
        savedId = await insertNotificationRow({
          target: tId,
          type: params.type,
          title: params.title,
          message: params.message,
          link: params.link || "",
          data: {
            ...(params.data || {}),
            targets: Array.from(targetIds),
            target_user_id: tId,
            client_id: newNotif.id,
          },
        });
      } catch (singleErr) {
        console.warn("Single target notification insert fallback:", singleErr);
      }
      if (savedId) {
        // Tell the recipient's other devices to fetch it (instant, content-free).
        sendNotificationPing({ ping: true, id: newNotif.id, targets: Array.from(recipientIds) });
        break;
      }
    }
  } catch (err) {
    console.warn("Supabase notification insert fallback:", err);
  }

  return newNotif;
}

/**
 * Writes one notification row through the create_notification() RPC. Direct INSERTs
 * into notifications are not allowed: the database checks that the sender is related
 * to the recipient (job interest, project request, business account, self, or admin).
 * `target` may be a user id or a contractor/supplier profile id.
 */
export async function insertNotificationRow(params: {
  target: string;
  type: string;
  title: string;
  message: string;
  link?: string;
  data?: Record<string, unknown>;
}): Promise<string | null> {
  const { data, error } = await supabase.rpc("create_notification" as never, {
    _target: params.target,
    _type: params.type,
    _title: params.title,
    _message: params.message,
    _link: params.link || "",
    _data: params.data || {},
  } as never);
  if (error) {
    console.warn("create_notification refused:", error.message);
    return null;
  }
  return (data as string | null) || null;
}

// In-memory cache for resolved contractor profile IDs
const contractorProfileIdCache = new Map<string, string>();

/**
 * Synchronously retrieves clean, cached notifications for a user from local storage (0ms instant hydration)
 */
export const getCachedUserNotifications = (userId?: string): AppNotification[] => {
  if (!userId) return [];

  const targetIds = new Set<string>([userId]);
  if (contractorProfileIdCache.has(userId)) {
    targetIds.add(contractorProfileIdCache.get(userId)!);
  }

  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith("screww_contractor_profile_")) {
        const uid = k.replace("screww_contractor_profile_", "");
        if (uid === userId) {
          const raw = localStorage.getItem(k);
          if (raw) {
            const parsed = JSON.parse(raw);
            if (parsed?.id) targetIds.add(parsed.id);
          }
        }
      }
    }
    const globalProf = localStorage.getItem("screww_contractor_profile");
    if (globalProf) {
      const parsed = JSON.parse(globalProf);
      if (parsed?.id) targetIds.add(parsed.id);
    }
  } catch (e) { /* ignore */ }

  const localNotifs = getLocalNotifications().filter((n) => {
    if (n.type === "job_interest" && n.data?.contractorId && targetIds.has(n.data.contractorId)) {
      return false;
    }
    if (targetIds.has(n.user_id)) return true;
    if (n.data?.targets && Array.isArray(n.data.targets)) {
      return n.data.targets.some((t: string) => targetIds.has(t));
    }
    return false;
  });

  const readIdentifiers = getReadIdentifiers();
  const map = new Map<string, AppNotification>();

  localNotifs.forEach((n) => {
    if (!n || !n.id) return;
    const baseId = n.id.includes("_") ? n.id.split("_").slice(0, 3).join("_") : n.id;
    // A saved row carries the id of the copy this browser cached (data.client_id): same notification.
    const dedupKey = typeof n.data?.client_id === "string" ? n.data.client_id : baseId;
    const isMarkedRead =
      Boolean(n.is_read) ||
      readIdentifiers.has(n.id) ||
      readIdentifiers.has(baseId);

    if (map.has(dedupKey)) {
      const existing = map.get(dedupKey)!;
      if (isMarkedRead) {
        existing.is_read = true;
      }
      return;
    }

    map.set(dedupKey, {
      ...n,
      is_read: Boolean(isMarkedRead),
    });
  });

  return Array.from(map.values())
    .filter((n) => !n.id.startsWith("welcome_") && !n.title?.includes("Notifications Ready"))
    .map((n) => {
      let msg = stripEmojisAndSymbols(n.message);
      if ((n.type === "like" || n.type === "post_like") && msg) {
        msg = msg.replace(/^.+?\s+liked your post/i, "Someone liked your post");
      }
      return {
        ...n,
        title: stripEmojisAndSymbols(n.title),
        message: msg,
      };
    })
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
};

const fetchWithTimeout = <T>(promise: PromiseLike<T> | Promise<T>, ms = 8000): Promise<T> => {
  return Promise.race([
    Promise.resolve(promise),
    new Promise<T>((_, reject) => setTimeout(() => reject(new Error("Timeout")), ms)),
  ]);
};

/**
 * Fetches all notifications for a user (DB + local cache merged + contractor profile aliases)
 */
export async function fetchUserNotifications(userId: string): Promise<AppNotification[]> {
  if (!userId) return [];

  const targetIds = new Set<string>([userId]);
  if (contractorProfileIdCache.has(userId)) {
    targetIds.add(contractorProfileIdCache.get(userId)!);
  }

  // Check local storage for contractor profile mappings
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith("screww_contractor_profile_")) {
        const uid = k.replace("screww_contractor_profile_", "");
        if (uid === userId) {
          const raw = localStorage.getItem(k);
          if (raw) {
            const parsed = JSON.parse(raw);
            if (parsed?.id) {
              targetIds.add(parsed.id);
              contractorProfileIdCache.set(userId, parsed.id);
            }
          }
        }
      }
    }
  } catch (e) { /* ignore */ }

  // If not found in cache, resolve contractor profile id asynchronously with timeout
  if (targetIds.size === 1 && isValidUUID(userId)) {
    try {
      const profRes = await fetchWithTimeout(
        supabase
          .from("contractor_profiles")
          .select("id, user_id")
          .or(`id.eq.${userId},user_id.eq.${userId}`)
          .maybeSingle(),
        1500
      );
      const prof = profRes?.data;
      if (prof?.id) {
        targetIds.add(prof.id);
        contractorProfileIdCache.set(userId, prof.id);
      }
      if (prof?.user_id) targetIds.add(prof.user_id);
    } catch (e) { /* ignore */ }
  }

  const idsArray = Array.from(targetIds);

  let dbNotifs: AppNotification[] = [];
  try {
    const { data, error } = await fetchWithTimeout(
      supabase
        .from("notifications")
        .select("*")
        .in("user_id", idsArray)
        .order("created_at", { ascending: false }),
      8000
    );

    if (!error && data) {
      dbNotifs = (data as unknown as AppNotification[]).filter(n => {
        if (n.type === "job_interest" && n.data?.contractorId && targetIds.has(n.data.contractorId)) {
          return false;
        }
        return true;
      });
    }
  } catch (err) {
    console.debug("Fetching remote notifications fallback/timeout:", err);
  }

  const localNotifs = getLocalNotifications().filter(n => {
    // A contractor who expressed interest must NEVER receive the job_interest notification
    if (n.type === "job_interest" && n.data?.contractorId && targetIds.has(n.data.contractorId)) {
      return false;
    }
    if (targetIds.has(n.user_id)) return true;
    if (n.data?.targets && Array.isArray(n.data.targets)) {
      return n.data.targets.some((t: string) => targetIds.has(t));
    }
    return false;
  });

  const readIdentifiers = getReadIdentifiers();

  // Merge and deduplicate strictly by unique notification ID (never by postId)
  const map = new Map<string, AppNotification>();
  const addDeduped = (n: AppNotification) => {
    if (!n || !n.id) return;

    // Semantic deduplication key: only deduplicate the EXACT SAME notification (ignoring target user suffix if any)
    const baseId = n.id.includes("_") ? n.id.split("_").slice(0, 3).join("_") : n.id;
    // A saved row carries the id of the copy this browser cached (data.client_id): same notification.
    const dedupKey = typeof n.data?.client_id === "string" ? n.data.client_id : baseId;

    const isMarkedRead =
      Boolean(n.is_read) ||
      readIdentifiers.has(n.id) ||
      readIdentifiers.has(baseId);

    if (map.has(dedupKey)) {
      const existing = map.get(dedupKey)!;
      if (isMarkedRead) {
        existing.is_read = true;
      }
      return;
    }

    map.set(dedupKey, {
      ...n,
      is_read: Boolean(isMarkedRead),
    });
  };

  dbNotifs.forEach(addDeduped);
  localNotifs.forEach(addDeduped);

  // Return clean list of actual notifications without any default/dummy starter notifications, stripping all emojis & symbols
  const cleanList = Array.from(map.values())
    .filter(n => !n.id.startsWith("welcome_") && !n.title?.includes("Notifications Ready"))
    .map(n => {
      let msg = stripEmojisAndSymbols(n.message);
      if ((n.type === "like" || n.type === "post_like") && msg) {
        msg = msg.replace(/^.+?\s+liked your post/i, "Someone liked your post");
      }
      return {
        ...n,
        title: stripEmojisAndSymbols(n.title),
        message: msg,
      };
    })
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

  // Cache latest merged list to local storage for instant future loads
  try {
    localStorage.setItem(LOCAL_NOTIFICATIONS_KEY, JSON.stringify(cleanList.slice(0, 100)));
  } catch { /* ignore */ }

  return cleanList;
}

/**
 * Mark a single notification as read
 */
export async function markNotificationAsRead(id: string): Promise<void> {
  const basePrefix = id.includes("_") ? id.split("_").slice(0, 2).join("_") : id;

  // Strictly only save notification ID or base prefix (never touch other post notifications)
  saveReadIdentifier(id, basePrefix);

  const localList = getLocalNotifications();
  const updatedList = localList.map(n => {
    const isSameId = n.id === id || n.id.startsWith(basePrefix);
    if (isSameId) {
      return { ...n, is_read: true };
    }
    return n;
  });

  localStorage.setItem(LOCAL_NOTIFICATIONS_KEY, JSON.stringify(updatedList));
  dispatchNotificationEvent({ id, action: "read" });

  try {
    await supabase
      .from("notifications")
      .update({ is_read: true } as any)
      .eq("id", id);
  } catch (e) {
    console.warn("Mark read DB fallback", e);
  }
}

/**
 * Mark all notifications as read for a user
 */
export async function markAllNotificationsAsRead(userId: string): Promise<void> {
  const localList = getLocalNotifications().map(n => {
    saveReadIdentifier(
      n.id,
      n.id.includes("_") ? n.id.split("_").slice(0, 2).join("_") : n.id
    );
    return { ...n, is_read: true };
  });
  localStorage.setItem(LOCAL_NOTIFICATIONS_KEY, JSON.stringify(localList));
  dispatchNotificationEvent({ userId, action: "all_read" });

  try {
    await supabase
      .from("notifications")
      .update({ is_read: true } as any)
      .eq("user_id", userId);
  } catch (e) {
    console.warn("Mark all read DB fallback", e);
  }
}

/**
 * Delete a single notification
 */
export async function deleteNotification(id: string): Promise<void> {
  saveReadIdentifier(id);
  const localList = getLocalNotifications().filter(n => n.id !== id);
  localStorage.setItem(LOCAL_NOTIFICATIONS_KEY, JSON.stringify(localList));
  dispatchNotificationEvent({ id, action: "deleted" });

  try {
    await supabase
      .from("notifications")
      .delete()
      .eq("id", id);
  } catch (e) {
    console.warn("Delete notification DB fallback", e);
  }
}

/**
 * Clear all notifications for a user
 */
export async function clearAllNotifications(userId: string): Promise<void> {
  const localList = getLocalNotifications().filter(n => n.user_id !== userId);
  localStorage.setItem(LOCAL_NOTIFICATIONS_KEY, JSON.stringify(localList));
  dispatchNotificationEvent({ userId, action: "cleared_all" });

  try {
    await supabase
      .from("notifications")
      .delete()
      .eq("user_id", userId);
  } catch (e) {
    console.warn("Clear all notifications DB fallback", e);
  }
}

/**
 * Track when a user views a contractor or supplier profile
 */
export async function trackProfileView(params: {
  targetId: string;
  targetType: "contractor" | "supplier";
  targetUserId?: string;
  viewerId?: string | null;
  viewerName?: string;
  viewerRole?: string;
  viewerLocation?: string;
  businessName?: string;
}) {
  // Prevent logging own profile view
  if (params.viewerId && params.targetUserId && params.viewerId === params.targetUserId) {
    return;
  }

  // Do not record views if the viewer is the profile owner
  if (params.viewerId && (params.viewerId === params.targetUserId || params.viewerId === params.targetId)) {
    return;
  }

  const throttleKey = `pv_throttled_${params.targetId}_${params.viewerId || 'anon'}`;
  const lastLogged = sessionStorage.getItem(throttleKey);
  const now = Date.now();
  if (lastLogged && now - parseInt(lastLogged, 10) < 5 * 60 * 1000) {
    // Throttled: Already logged view within past 5 minutes in this session
    return;
  }
  sessionStorage.setItem(throttleKey, now.toString());

  const viewRecord: ProfileViewRecord = {
    id: "view_" + Math.random().toString(36).substring(2) + "_" + Date.now(),
    target_id: params.targetId,
    target_type: params.targetType,
    target_user_id: params.targetUserId,
    viewer_id: params.viewerId || null,
    viewer_name: params.viewerName || (params.viewerRole === "homeowner" ? "Homeowner" : "Interested Client"),
    viewer_role: params.viewerRole || "homeowner",
    viewer_location: params.viewerLocation || "Local Area",
    created_at: getNowIST()
  };

  saveLocalView(viewRecord);

  try {
    await supabase
      .from("profile_views")
      .insert({
        target_id: params.targetId,
        target_type: params.targetType,
        target_user_id: params.targetUserId,
        viewer_id: params.viewerId || null,
        viewer_name: viewRecord.viewer_name,
        viewer_role: viewRecord.viewer_role,
        viewer_location: viewRecord.viewer_location
      } as any);
  } catch (err) {
    console.warn("DB profile_views insert fallback:", err);
  }

  // Trigger notification to the contractor or supplier owner
  if (params.targetUserId) {
    const viewerDisplay = params.viewerName && params.viewerName !== "Anonymous Visitor" 
      ? params.viewerName 
      : `${params.viewerRole === 'supplier' ? 'A Supplier' : params.viewerRole === 'contractor' ? 'A Contractor' : 'A Homeowner'}`;

    await createNotification({
      userId: params.targetUserId,
      type: "profile_view",
      title: "New Profile View",
      message: `${viewerDisplay} from ${viewRecord.viewer_location || 'your city'} just viewed your ${params.targetType} profile page.`,
      link: params.targetType === "contractor" ? "/dashboard?tab=analytics" : "/supplier-dashboard?tab=analytics",
      data: {
        viewerRole: params.viewerRole,
        viewerLocation: viewRecord.viewer_location,
        targetId: params.targetId
      }
    });
  }
}

/**
 * Get profile analytics (Views count, graph data for past 7 days, recent viewers list)
 */
export async function getProfileAnalytics(targetId: string, targetUserId?: string) {
  let dbViews: ProfileViewRecord[] = [];

  try {
    const { data, error } = await supabase
      .from("profile_views")
      .select("*")
      .or(`target_id.eq.${targetId}${targetUserId ? `,target_user_id.eq.${targetUserId}` : ''}`)
      .order("created_at", { ascending: false })
      .limit(100);

    if (!error && data) {
      dbViews = data as unknown as ProfileViewRecord[];
    }
  } catch (e) {
    console.warn("DB fetch views fallback", e);
  }

  const localViews = getLocalViews().filter(
    v => v.target_id === targetId || (targetUserId && v.target_user_id === targetUserId)
  );

  const viewMap = new Map<string, ProfileViewRecord>();
  localViews.forEach(v => viewMap.set(v.id, v));
  dbViews.forEach(v => viewMap.set(v.id, v));

  const allViews = Array.from(viewMap.values())
    .filter(v => v && v.id && !v.id.startsWith("seed_view_"))
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

  // Calculate stats for past 7 days chart
  const days: { [key: string]: number } = {};
  const dayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const today = new Date();
  
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(today.getDate() - i);
    const key = d.toISOString().split("T")[0];
    days[key] = 0;
  }

  allViews.forEach(v => {
    const dayKey = v.created_at.split("T")[0];
    if (days[dayKey] !== undefined) {
      days[dayKey]++;
    }
  });

  const chartData = Object.entries(days).map(([dateStr, count]) => {
    const d = new Date(dateStr);
    return {
      date: dateStr,
      day: dayNames[d.getDay()],
      views: count
    };
  });

  const totalViews = allViews.length;
  const past7DaysViews = Object.values(days).reduce((a, b) => a + b, 0);

  return {
    totalViews,
    past7DaysViews,
    viewsTrend: past7DaysViews > 0 ? `+${past7DaysViews}` : "0%",
    chartData,
    recentViewers: allViews.slice(0, 15)
  };
}
