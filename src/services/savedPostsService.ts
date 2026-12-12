/**
 * Saved feed posts.
 *
 * The database table `saved_items` (item_type = 'post') is the source of truth. Feed posts live inside
 * contractor profile JSON, so each saved row keeps a small snapshot to render the Saved list.
 * localStorage caches the signed-in user's list; `syncSavedPosts()` replaces it with the server copy.
 */
import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";

export interface SavedFeedPost {
  id: string; // Post ID
  contractorId: string;
  contractorUserId?: string;
  contractorName: string;
  contractorAvatar?: string;
  trade?: string;
  location?: string;
  isVerified?: boolean;
  content: string;
  media?: Array<{ type: "image" | "video"; url: string }>;
  createdAt?: string;
  savedAt: string;
  likesCount?: number;
  commentsCount?: number;
}

export const SAVED_POSTS_UPDATED_EVENT = "screww_saved_posts_updated";

const getStorageKey = (userId?: string | null): string =>
  userId ? `screww_saved_feed_posts_${userId}` : "screww_saved_feed_posts";

const isStoredUrl = (url: unknown): url is string =>
  typeof url === "string" && url.length > 0 && url.length < 2048 && !url.startsWith("data:");

function readCache(userId?: string | null): SavedFeedPost[] {
  try {
    const raw = localStorage.getItem(getStorageKey(userId));
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((p) => p && p.id) : [];
  } catch {
    return [];
  }
}

function writeCache(userId: string | null | undefined, list: SavedFeedPost[], detail?: Record<string, unknown>): void {
  try {
    localStorage.setItem(getStorageKey(userId), JSON.stringify(list));
  } catch {
    /* storage full or blocked */
  }
  window.dispatchEvent(new CustomEvent(SAVED_POSTS_UPDATED_EVENT, { detail }));
}

/** The snapshot stored on the server: no inline files, bounded text. */
export function toSnapshot(p: SavedFeedPost): SavedFeedPost {
  return {
    ...p,
    contractorAvatar: isStoredUrl(p.contractorAvatar) ? p.contractorAvatar : "",
    content: String(p.content || "").slice(0, 2000),
    media: (p.media || []).filter((m) => m && isStoredUrl(m.url)).slice(0, 6),
  };
}

export function getSavedPosts(userId?: string | null): SavedFeedPost[] {
  return readCache(userId);
}

export function isPostSaved(postId: string, userId?: string | null): boolean {
  if (!postId) return false;
  return readCache(userId).some((p) => String(p.id) === String(postId));
}

async function persist(userId: string | null | undefined, post: SavedFeedPost, saved: boolean): Promise<void> {
  if (!userId) return;
  try {
    if (saved) {
      const { error } = await supabase.from("saved_items").upsert(
        {
          user_id: userId,
          item_type: "post",
          item_id: String(post.id).slice(0, 100),
          snapshot: toSnapshot(post) as unknown as { [key: string]: Json },
        },
        { onConflict: "user_id,item_type,item_id", ignoreDuplicates: true }
      );
      if (error) throw error;
    } else {
      const { error } = await supabase
        .from("saved_items")
        .delete()
        .eq("user_id", userId)
        .eq("item_type", "post")
        .eq("item_id", String(post.id));
      if (error) throw error;
    }
  } catch (err) {
    console.warn("Could not save post on the server:", err);
    void syncSavedPosts(userId);
  }
}

function fromFeedPost(post: any): SavedFeedPost {
  return {
    id: String(post.id),
    contractorId: post.contractorId || "contractor",
    contractorUserId: post.contractorUserId || undefined,
    contractorName: post.contractorName || "Contractor",
    contractorAvatar: post.contractorAvatar || "",
    trade: post.trade || "Contractor",
    location: post.location || post.contractorCity || "India",
    isVerified: Boolean(post.isVerified),
    content: post.content || "",
    media: Array.isArray(post.media) ? post.media : [],
    createdAt: post.createdAt,
    savedAt: new Date().toISOString(),
    likesCount: typeof post.likesCount === "number" ? post.likesCount : 0,
    commentsCount: typeof post.commentsCount === "number" ? post.commentsCount : 0,
  };
}

export function savePost(post: any, userId?: string | null): boolean {
  if (!post || !post.id) return false;
  const list = readCache(userId);
  if (list.some((p) => String(p.id) === String(post.id))) return true;
  const entry = fromFeedPost(post);
  writeCache(userId, [entry, ...list], { postId: post.id, saved: true });
  void persist(userId, entry, true);
  return true;
}

export function removeSavedPost(postId: string, userId?: string | null): boolean {
  if (!postId) return false;
  const list = readCache(userId);
  const removed = list.find((p) => String(p.id) === String(postId));
  writeCache(
    userId,
    list.filter((p) => String(p.id) !== String(postId)),
    { postId, saved: false }
  );
  void persist(userId, removed || fromFeedPost({ id: postId }), false);
  return true;
}

/** Toggles saved status. Returns true if now saved. */
export function toggleSavePost(post: any, userId?: string | null): boolean {
  if (!post || !post.id) return false;
  if (isPostSaved(post.id, userId)) {
    removeSavedPost(post.id, userId);
    return false;
  }
  savePost(post, userId);
  return true;
}

/** Replaces the cached list with the server copy. */
export async function syncSavedPosts(userId: string): Promise<SavedFeedPost[] | null> {
  const { data, error } = await supabase
    .from("saved_items")
    .select("item_id, snapshot, created_at")
    .eq("user_id", userId)
    .eq("item_type", "post")
    .order("created_at", { ascending: false })
    .limit(2000);
  if (error || !data) return null;
  const list: SavedFeedPost[] = data.map((row) => {
    const snap = (row.snapshot && typeof row.snapshot === "object" ? row.snapshot : {}) as Partial<SavedFeedPost>;
    return {
      contractorId: "contractor",
      contractorName: "Contractor",
      content: "",
      ...snap,
      id: row.item_id,
      savedAt: row.created_at,
    };
  });
  writeCache(userId, list, { synced: true });
  return list;
}
