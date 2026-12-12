/**
 * Liked / saved job posts on the Job Board.
 * Source of truth: `saved_items` (item_type = 'job'). localStorage caches the ids per user.
 */
import { supabase } from "@/integrations/supabase/client";

export const LIKED_JOBS_UPDATED_EVENT = "screww_liked_jobs_updated";

const keyFor = (userId: string) => `screww_liked_projects_${userId}`;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function getLikedJobIds(userId?: string | null): Set<string> {
  if (!userId) return new Set();
  try {
    const raw = localStorage.getItem(keyFor(userId));
    const parsed = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(parsed) ? parsed.map(String) : []);
  } catch {
    return new Set();
  }
}

function writeCache(userId: string, ids: Set<string>): void {
  try {
    localStorage.setItem(keyFor(userId), JSON.stringify(Array.from(ids)));
  } catch {
    /* ignore */
  }
  window.dispatchEvent(new CustomEvent(LIKED_JOBS_UPDATED_EVENT));
}

/** Optimistically updates the cache, then the server. Resyncs from the server if the write fails. */
export function setJobLiked(userId: string, jobId: string, liked: boolean): Set<string> {
  const ids = getLikedJobIds(userId);
  if (liked) ids.add(jobId);
  else ids.delete(jobId);
  writeCache(userId, ids);

  if (UUID_RE.test(jobId)) {
    const write = liked
      ? supabase
          .from("saved_items")
          .upsert(
            { user_id: userId, item_type: "job", item_id: jobId },
            { onConflict: "user_id,item_type,item_id", ignoreDuplicates: true }
          )
      : supabase.from("saved_items").delete().eq("user_id", userId).eq("item_type", "job").eq("item_id", jobId);
    void Promise.resolve(write).then(({ error }) => {
      if (error) {
        console.warn("Could not save the job like on the server:", error);
        void syncLikedJobs(userId);
      }
    });
  }
  return ids;
}

export async function syncLikedJobs(userId: string): Promise<Set<string> | null> {
  const { data, error } = await supabase
    .from("saved_items")
    .select("item_id")
    .eq("user_id", userId)
    .eq("item_type", "job")
    .limit(2000);
  if (error || !data) return null;
  const ids = new Set(data.map((r) => r.item_id));
  writeCache(userId, ids);
  return ids;
}
