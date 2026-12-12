/**
 * Feed likes & comments stored in the database (feed_post_likes / feed_post_comments).
 * The database is the source of truth; localStorage is only an instant-render cache.
 * Realtime fan-out still goes through broadcastFeedInteraction (AGENTS.md §3).
 */
import { supabase } from "@/integrations/supabase/client";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const asContractorId = (id?: string | null) => (id && UUID_RE.test(id) ? id : null);

export interface DbFeedComment {
  id: string;
  authorName: string;
  text: string;
  createdAt: string;
  userId: string;
}

export interface FeedPostStats {
  likesCount: number;
  commentsCount: number;
  likedByMe: boolean;
}

const db = supabase;

export async function setPostLiked(postId: string, contractorId: string | undefined, liked: boolean): Promise<boolean> {
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return false;
  if (liked) {
    const { error } = await db
      .from("feed_post_likes")
      .upsert({ post_id: postId, user_id: auth.user.id, contractor_id: asContractorId(contractorId) }, { onConflict: "post_id,user_id", ignoreDuplicates: true });
    return !error;
  }
  const { error } = await db.from("feed_post_likes").delete().eq("post_id", postId).eq("user_id", auth.user.id);
  return !error;
}

export async function addPostComment(
  postId: string,
  contractorId: string | undefined,
  text: string,
  authorName: string
): Promise<DbFeedComment | null> {
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return null;
  const { data, error } = await db
    .from("feed_post_comments")
    .insert({
      post_id: postId,
      user_id: auth.user.id,
      contractor_id: asContractorId(contractorId),
      author_name: authorName.slice(0, 120),
      body: text.slice(0, 2000),
    })
    .select("id, author_name, body, created_at, user_id")
    .single();
  if (error || !data) return null;
  return { id: data.id, authorName: data.author_name, text: data.body, createdAt: data.created_at, userId: data.user_id };
}

/** Stats + latest comments for a page of posts. */
export async function fetchPostInteractions(postIds: string[]): Promise<{
  stats: Map<string, FeedPostStats>;
  comments: Map<string, DbFeedComment[]>;
}> {
  const stats = new Map<string, FeedPostStats>();
  const comments = new Map<string, DbFeedComment[]>();
  const ids = Array.from(new Set(postIds.filter(Boolean))).slice(0, 200);
  if (ids.length === 0) return { stats, comments };

  const [statsRes, commentsRes] = await Promise.all([
    db.rpc("feed_post_stats", { _post_ids: ids }),
    db
      .from("feed_post_comments")
      .select("id, post_id, author_name, body, created_at, user_id")
      .in("post_id", ids)
      .order("created_at", { ascending: false })
      .limit(1000),
  ]);

  for (const r of statsRes.data || []) {
    stats.set(r.post_id, { likesCount: Number(r.likes_count), commentsCount: Number(r.comments_count), likedByMe: Boolean(r.liked_by_me) });
  }
  for (const c of commentsRes.data || []) {
    const list = comments.get(c.post_id) || [];
    list.push({ id: c.id, authorName: c.author_name, text: c.body, createdAt: c.created_at, userId: c.user_id });
    comments.set(c.post_id, list);
  }
  return { stats, comments };
}
