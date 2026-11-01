/**
 * Saved Feed Posts Service
 * Allows users to bookmark and save individual feed posts and showcases.
 */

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

const getStorageKey = (userId?: string | null): string => {
  return userId ? `screww_saved_feed_posts_${userId}` : "screww_saved_feed_posts";
};

/**
 * Returns all saved feed posts for the specified user or guest
 */
export function getSavedPosts(userId?: string | null): SavedFeedPost[] {
  try {
    const key = getStorageKey(userId);
    const raw = localStorage.getItem(key);
    let list: SavedFeedPost[] = [];

    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) list = parsed;
      } catch {}
    }

    // Also check global fallback if user has none
    if (list.length === 0 && userId) {
      const globalRaw = localStorage.getItem("screww_saved_feed_posts");
      if (globalRaw) {
        try {
          const parsed = JSON.parse(globalRaw);
          if (Array.isArray(parsed) && parsed.length > 0) {
            list = parsed;
            localStorage.setItem(key, JSON.stringify(list));
          }
        } catch {}
      }
    }

    return list;
  } catch (err) {
    console.warn("Could not read saved feed posts:", err);
    return [];
  }
}

/**
 * Checks whether a specific post ID is currently saved
 */
export function isPostSaved(postId: string, userId?: string | null): boolean {
  if (!postId) return false;
  const list = getSavedPosts(userId);
  return list.some((p) => String(p.id) === String(postId));
}

/**
 * Saves a feed post
 */
export function savePost(post: any, userId?: string | null): boolean {
  if (!post || !post.id) return false;

  try {
    const key = getStorageKey(userId);
    const list = getSavedPosts(userId);

    const exists = list.some((p) => String(p.id) === String(post.id));
    if (exists) return true;

    const newSaved: SavedFeedPost = {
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

    const updated = [newSaved, ...list];
    localStorage.setItem(key, JSON.stringify(updated));
    localStorage.setItem("screww_saved_feed_posts", JSON.stringify(updated));

    window.dispatchEvent(new CustomEvent(SAVED_POSTS_UPDATED_EVENT, { detail: { postId: post.id, saved: true } }));
    window.dispatchEvent(new Event("storage"));
    return true;
  } catch (err) {
    console.warn("Could not save feed post:", err);
    return false;
  }
}

/**
 * Removes a saved feed post
 */
export function removeSavedPost(postId: string, userId?: string | null): boolean {
  if (!postId) return false;

  try {
    const key = getStorageKey(userId);
    const list = getSavedPosts(userId);

    const filtered = list.filter((p) => String(p.id) !== String(postId));
    localStorage.setItem(key, JSON.stringify(filtered));
    localStorage.setItem("screww_saved_feed_posts", JSON.stringify(filtered));

    window.dispatchEvent(new CustomEvent(SAVED_POSTS_UPDATED_EVENT, { detail: { postId, saved: false } }));
    window.dispatchEvent(new Event("storage"));
    return true;
  } catch (err) {
    console.warn("Could not remove saved feed post:", err);
    return false;
  }
}

/**
 * Toggles saved status of a feed post
 * Returns true if now saved, false if unsaved
 */
export function toggleSavePost(post: any, userId?: string | null): boolean {
  if (!post || !post.id) return false;

  const current = isPostSaved(post.id, userId);
  if (current) {
    removeSavedPost(post.id, userId);
    return false;
  } else {
    savePost(post, userId);
    return true;
  }
}
