/**
 * Keeps per-user state (followed contractors, saved posts, liked jobs) in step with the database.
 *
 * - Once per user and device: imports what older app versions kept only in localStorage.
 * - On sign-in and when the app comes back to the foreground (at most once a minute):
 *   replaces the local caches with the server copy, so changes made on another device show up.
 */
import { useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { syncSavedContractors } from "@/services/savedContractorsService";
import { syncSavedPosts, toSnapshot, type SavedFeedPost } from "@/services/savedPostsService";
import { syncLikedJobs } from "@/services/savedJobsService";
import type { Json } from "@/integrations/supabase/types";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const importFlag = (uid: string) => `screww_user_state_imported_v1_${uid}`;
// Older versions mirrored the signed-in user's lists into these shared keys, so on a shared
// device they could hold another account's data. They are never imported and are removed.
const LEGACY_SHARED_KEYS = ["screww_saved_contractors", "screww_saved_feed_posts", "screww_followed_contractors"];

function readArray(key: string): unknown[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(key) || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function importLocalUserState(uid: string): Promise<void> {
  if (localStorage.getItem(importFlag(uid))) return;

  const contractorIds = new Set<string>();
  readArray(`screww_saved_contractors_${uid}`).forEach((c) => {
    const item = c as { id?: unknown; userId?: unknown };
    [item?.id, item?.userId].forEach((v) => typeof v === "string" && UUID_RE.test(v) && contractorIds.add(v));
  });
  readArray(`screww_followed_contractors_${uid}`).forEach(
    (v) => typeof v === "string" && UUID_RE.test(v) && contractorIds.add(v)
  );

  const posts = readArray(`screww_saved_feed_posts_${uid}`)
    .filter((p): p is SavedFeedPost => Boolean(p && typeof p === "object" && (p as SavedFeedPost).id))
    .slice(0, 300)
    .map((p) => toSnapshot({ ...p, id: String(p.id) }));

  const jobIds = readArray(`screww_liked_projects_${uid}`).filter(
    (v): v is string => typeof v === "string" && UUID_RE.test(v)
  );

  if (contractorIds.size || posts.length || jobIds.length) {
    const { error } = await supabase.rpc("import_local_user_state", {
      _contractor_ids: Array.from(contractorIds).slice(0, 500),
      _posts: posts as unknown as Json,
      _job_ids: jobIds.slice(0, 500),
    });
    if (error) {
      console.warn("Could not import saved items from this device:", error.message);
      return; // try again next time
    }
  }

  try {
    localStorage.setItem(importFlag(uid), new Date().toISOString());
    localStorage.removeItem(`screww_followed_contractors_${uid}`);
    LEGACY_SHARED_KEYS.forEach((k) => localStorage.removeItem(k));
  } catch {
    /* ignore */
  }
}

export async function syncUserState(uid: string): Promise<void> {
  await importLocalUserState(uid);
  await Promise.allSettled([syncSavedContractors(uid), syncSavedPosts(uid), syncLikedJobs(uid)]);
}

const MIN_INTERVAL_MS = 60_000;

/** Mount once inside AuthProvider. Renders nothing. */
export function UserStateSync(): null {
  const { user } = useAuth();
  const uid = user?.id;

  useEffect(() => {
    if (!uid) return;
    let last = 0;
    let running = false;
    const run = () => {
      const now = Date.now();
      if (running || now - last < MIN_INTERVAL_MS) return;
      running = true;
      last = now;
      void syncUserState(uid).finally(() => {
        running = false;
      });
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") run();
    };
    run();
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [uid]);

  return null;
}
