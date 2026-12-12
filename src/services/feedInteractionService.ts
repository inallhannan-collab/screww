import { supabase } from "@/integrations/supabase/client";
import { FeedPost, FeedMediaItem, FeedComment } from "@/pages/Feed";
import { formatRealtimeTimeAgo, getNowIST } from "@/lib/timeUtils";
import { sanitizeContractorName } from "@/lib/contractorUtils";

export const isVideoUrl = (url?: string): boolean => {
  if (!url) return false;
  const clean = url.split("?")[0].toLowerCase();
  return (
    clean.endsWith(".mp4") ||
    clean.endsWith(".webm") ||
    clean.endsWith(".mov") ||
    clean.endsWith(".ogg") ||
    clean.endsWith(".m4v") ||
    clean.startsWith("data:video/") ||
    clean.startsWith("blob:")
  );
};

/**
 * Loads all accessible feed posts by merging Supabase database posts and localStorage posts
 */
export async function fetchAllFeedPosts(currentUserId?: string | null): Promise<FeedPost[]> {
  const postsMap = new Map<string, FeedPost>();

  // 1. Check cached feed posts in localStorage first for instant response
  try {
    const cachedRaw = localStorage.getItem("screww_feed_cached_posts_v1");
    if (cachedRaw) {
      const cached = JSON.parse(cachedRaw);
      if (Array.isArray(cached)) {
        for (const p of cached) {
          if (p?.id) postsMap.set(p.id, p);
        }
      }
    }
  } catch { /* ignore */ }

  // 2. Fetch remote posts from Supabase contractor_profiles
  try {
    const { data: contractorProfiles, error } = await supabase
      .from("contractor_profiles")
      .select("id, user_id, business_name, category, city, areas_served, years_experience, is_verified, reference_contacts, created_at")
      .order("created_at", { ascending: false })
      .limit(60);

    if (!error && Array.isArray(contractorProfiles)) {
      for (const cp of contractorProfiles) {
        if (!cp.reference_contacts || typeof cp.reference_contacts !== "object") continue;
        const refContacts = cp.reference_contacts as any;
        const rawPosts = refContacts.posts;
        if (!Array.isArray(rawPosts) || rawPosts.length === 0) continue;

        const contractorAvatar = refContacts.avatar_url || "";
        const contractorName = sanitizeContractorName([cp.business_name], "Verified Contractor");
        const trade = cp.category || "General Contractor";
        const experience = cp.years_experience ? `${cp.years_experience}+ Yrs` : "Experienced";
        const location = cp.city || "India";
        const isVerified = Boolean(cp.is_verified);

        for (const p of rawPosts) {
          if (!p || !p.content || !p.id) continue;
          if (typeof p.id === "string" && (p.id.startsWith("seed_post_") || p.id.startsWith("feed-"))) continue;

          const mediaItems: FeedMediaItem[] = [];
          if (Array.isArray(p.media)) {
            for (const m of p.media) {
              if (typeof m === "string" && m.trim()) {
                mediaItems.push({
                  type: isVideoUrl(m) ? "video" : "image",
                  url: m.trim(),
                });
              } else if (m && typeof m === "object" && m.url) {
                mediaItems.push({
                  type: m.type === "video" || isVideoUrl(m.url) ? "video" : "image",
                  url: m.url,
                });
              }
            }
          }

          const rawLikes = typeof p.likesCount === "number" ? p.likesCount : 0;
          let likesCount = rawLikes;
          try {
            const isLiked = localStorage.getItem(`screww_feed_like_${p.id}`) === "true";
            if (isLiked && likesCount === 0) likesCount = 1;
          } catch { /* ignore */ }

          let comments: FeedComment[] = [];
          if (Array.isArray(p.comments)) {
            comments = p.comments.map((c: any) => ({
              id: String(c.id || Math.random().toString()),
              authorName: c.authorName || c.author_name || "User",
              text: c.text || c.content || "",
              createdAt: c.createdAt || c.created_at,
              timeAgo: formatRealtimeTimeAgo(c.createdAt || c.created_at || c.timeAgo),
            }));
          }

          try {
            const localCommentsRaw = localStorage.getItem(`screww_feed_comments_${p.id}`);
            if (localCommentsRaw) {
              const localParsed = JSON.parse(localCommentsRaw);
              if (Array.isArray(localParsed)) {
                const commentMap = new Map<string, FeedComment>();
                comments.forEach((c) => commentMap.set(c.id, c));
                localParsed.forEach((c) => {
                  commentMap.set(c.id, {
                    id: String(c.id),
                    authorName: c.authorName || "User",
                    text: c.text || "",
                    createdAt: c.createdAt,
                    timeAgo: formatRealtimeTimeAgo(c.createdAt || c.timeAgo),
                  });
                });
                comments = Array.from(commentMap.values());
              }
            }
          } catch { /* ignore */ }

          postsMap.set(p.id, {
            id: p.id,
            contractorId: cp.id,
            contractorUserId: cp.user_id,
            contractorName,
            contractorAvatar,
            isVerified,
            trade,
            experience,
            location,
            timeAgo: formatRealtimeTimeAgo(p.createdAt || p.created_at),
            createdAt: p.createdAt || p.created_at || getNowIST(),
            content: p.content,
            projectTag: p.projectTag || "Work Showcase",
            media: mediaItems,
            likesCount,
            commentsCount: comments.length,
            sharesCount: p.sharesCount || 0,
            comments,
          });
        }
      }
    }
  } catch (err) {
    console.warn("Could not fetch remote feed posts:", err);
  }

  // 3. Check contractor session posts from localStorage
  try {
    const candidateKeys = [
      currentUserId ? `screww_contractor_posts_${currentUserId}` : null,
      "screww_feed_contractor_posts",
    ].filter(Boolean) as string[];

    for (const key of candidateKeys) {
      const raw = localStorage.getItem(key);
      if (raw) {
        try {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            for (const p of parsed) {
              if (p?.id && !postsMap.has(p.id) && p.content) {
                postsMap.set(p.id, {
                  ...p,
                  comments: p.comments || [],
                  media: p.media || [],
                  likesCount: p.likesCount || 0,
                  commentsCount: (p.comments || []).length,
                  sharesCount: p.sharesCount || 0,
                });
              }
            }
          }
        } catch { /* ignore */ }
      }
    }
  } catch { /* ignore */ }

  const result = Array.from(postsMap.values());
  try {
    localStorage.setItem("screww_feed_cached_posts_v1", JSON.stringify(result));
  } catch { /* ignore */ }

  return result;
}

/**
 * Returns all feed posts liked by the user
 */
export async function getLikedPosts(userId?: string | null): Promise<FeedPost[]> {
  const allPosts = await fetchAllFeedPosts(userId);
  return allPosts.filter((p) => {
    return (
      localStorage.getItem(`screww_feed_like_${p.id}`) === "true" ||
      (userId && localStorage.getItem(`screww_feed_like_${userId}_${p.id}`) === "true")
    );
  });
}

/**
 * Returns all feed posts commented on by the user
 */
export async function getCommentedPosts(userId?: string | null, userName?: string | null, userEmail?: string | null): Promise<FeedPost[]> {
  const allPosts = await fetchAllFeedPosts(userId);
  let commentedIds: string[] = [];
  try {
    commentedIds = JSON.parse(localStorage.getItem("screww_commented_post_ids") || "[]");
  } catch { /* ignore */ }

  return allPosts.filter((p) => {
    const isMarked =
      localStorage.getItem(`screww_user_commented_${p.id}`) === "true" ||
      commentedIds.includes(p.id);

    const hasMatchingComment = p.comments?.some((c) => {
      return (
        (userName && c.authorName?.toLowerCase() === userName.toLowerCase()) ||
        (userEmail && c.authorName?.toLowerCase() === userEmail.split("@")[0].toLowerCase())
      );
    });

    return Boolean(isMarked || hasMatchingComment);
  });
}
