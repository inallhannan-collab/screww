import { supabase } from "@/integrations/supabase/client";

export interface FollowerUser {
  id: string;
  name: string;
  email?: string;
  avatarUrl?: string;
  role?: string;
  location?: string;
  followedAt: string;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Followers of a contractor, newest first, read from `contractor_follows`.
 * Row-level security lets only the contractor (and each follower) read these rows,
 * so this returns an empty list for anyone else.
 */
export async function getContractorFollowers(
  contractorId: string,
  contractorUserId?: string
): Promise<FollowerUser[]> {
  let profileId = UUID_RE.test(contractorId || "") ? contractorId : "";

  // Callers sometimes only know the contractor's user id: resolve the profile id.
  if (contractorUserId && UUID_RE.test(contractorUserId)) {
    const { data } = await supabase
      .from("contractor_profiles")
      .select("id")
      .or(`id.eq.${profileId || contractorUserId},user_id.eq.${contractorUserId}`)
      .limit(1)
      .maybeSingle();
    if (data?.id) profileId = data.id;
  }
  if (!profileId) return [];

  const { data: rows, error } = await supabase
    .from("contractor_follows")
    .select("follower_id, created_at")
    .eq("contractor_id", profileId)
    .order("created_at", { ascending: false })
    .limit(1000);
  if (error || !rows || rows.length === 0) return [];

  const ids = rows.map((r) => r.follower_id);
  const profiles = new Map<string, { full_name: string | null; avatar_url: string | null }>();
  const roles = new Map<string, string>();
  for (let i = 0; i < ids.length; i += 200) {
    const chunk = ids.slice(i, i + 200);
    const [{ data: pp }, { data: rr }] = await Promise.all([
      supabase.from("public_profiles").select("id, full_name, avatar_url").in("id", chunk),
      supabase.from("contractor_profiles").select("user_id").in("user_id", chunk),
    ]);
    (pp || []).forEach((p) => p.id && profiles.set(p.id, p));
    (rr || []).forEach((r) => roles.set(r.user_id, "Professional"));
  }

  return rows.map((r) => {
    const p = profiles.get(r.follower_id);
    return {
      id: r.follower_id,
      name: p?.full_name || "SCREWW member",
      avatarUrl: p?.avatar_url || undefined,
      role: roles.get(r.follower_id) || "Homeowner",
      followedAt: r.created_at,
    };
  });
}

/** Public follower count for a contractor profile (no names). */
export async function getFollowerCount(contractorProfileId: string): Promise<number> {
  if (!UUID_RE.test(contractorProfileId || "")) return 0;
  const { data, error } = await supabase.rpc("contractor_follower_count", { _contractor_id: contractorProfileId });
  return error || typeof data !== "number" ? 0 : data;
}
