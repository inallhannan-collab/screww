/**
 * Saved / followed contractors.
 *
 * The database table `contractor_follows` is the source of truth (one row per follower and contractor).
 * localStorage only caches the list for the signed-in user so the UI can render instantly and offline;
 * `syncSavedContractors()` replaces the cache with the server copy. Guests keep a device-only list.
 */
import { supabase } from "@/integrations/supabase/client";
import { sanitizeContractorName } from "@/lib/contractorUtils";

export interface SavedContractor {
  id: string;
  userId?: string;
  name: string;
  trade: string;
  location: string;
  experience?: string;
  rating?: number | string;
  avatarImage?: string;
  verified?: boolean;
  savedAt: string;
}

type ContractorInput = {
  id: string;
  userId?: string;
  name: string;
  trade?: string;
  location?: string;
  experience?: string;
  rating?: number | string;
  avatarImage?: string;
  verified?: boolean;
};

const STORAGE_KEY_PREFIX = "screww_saved_contractors";
export const SAVED_CONTRACTORS_UPDATED_EVENT = "screww_saved_contractors_updated";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isUuid = (v: unknown): v is string => typeof v === "string" && UUID_RE.test(v);

const resolveStorageKey = (userId?: string): string =>
  userId ? `${STORAGE_KEY_PREFIX}_${userId}` : STORAGE_KEY_PREFIX;

function readCache(userId?: string): SavedContractor[] {
  try {
    const raw = localStorage.getItem(resolveStorageKey(userId));
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((c) => c && c.id) : [];
  } catch {
    return [];
  }
}

function writeCache(userId: string | undefined, list: SavedContractor[], detail?: Record<string, unknown>): void {
  try {
    localStorage.setItem(resolveStorageKey(userId), JSON.stringify(list));
  } catch {
    /* storage full or blocked: the server copy is still the truth */
  }
  window.dispatchEvent(new CustomEvent(SAVED_CONTRACTORS_UPDATED_EVENT, { detail }));
}

const matches = (item: SavedContractor, targetId: string, targetUserId: string | null): boolean =>
  String(item.id) === targetId ||
  Boolean(targetUserId && item.userId === targetUserId) ||
  Boolean(item.userId && String(item.userId) === targetId);

function toEntry(contractor: ContractorInput): SavedContractor {
  return {
    id: String(contractor.id),
    userId: contractor.userId ? String(contractor.userId) : undefined,
    name: contractor.name || "Contractor",
    trade: contractor.trade || "General Construction",
    location: contractor.location || "India",
    experience: contractor.experience || "Verified",
    rating: contractor.rating,
    avatarImage: contractor.avatarImage || "",
    verified: Boolean(contractor.verified),
    savedAt: new Date().toISOString(),
  };
}

/** Writes the follow to the server. On failure the cache is reconciled from the server. */
async function persistFollow(userId: string | undefined, entry: SavedContractor, follow: boolean): Promise<void> {
  if (!userId) return; // guests: device-only list
  const ids = [entry.id, entry.userId].filter(isUuid);
  if (ids.length === 0) return;
  try {
    if (follow) {
      // Accepts a contractor profile id or the contractor's user id; unknown or own ids are skipped.
      const { error } = await supabase.rpc("import_local_user_state", { _contractor_ids: ids });
      if (error) throw error;
    } else {
      const { error } = await supabase
        .from("contractor_follows")
        .delete()
        .eq("follower_id", userId)
        .in("contractor_id", ids);
      if (error) throw error;
    }
  } catch (err) {
    console.warn("Could not save follow on the server:", err);
    void syncSavedContractors(userId);
  }
}

/** All saved contractors for the user (or the guest list on this device). */
export function getSavedContractors(userId?: string): SavedContractor[] {
  return readCache(userId);
}

export function isContractorSaved(contractorId: string, userId?: string): boolean {
  if (!contractorId) return false;
  const target = String(contractorId);
  return readCache(userId).some((item) => matches(item, target, null));
}

/** Saves (follows) a contractor, or refreshes the cached card details if already saved. */
export function saveContractor(contractor: ContractorInput, userId?: string): void {
  const list = readCache(userId);
  const targetId = String(contractor.id);
  const targetUserId = contractor.userId ? String(contractor.userId) : null;
  const idx = list.findIndex((item) => matches(item, targetId, targetUserId));

  if (idx >= 0) {
    const cur = list[idx];
    list[idx] = {
      ...cur,
      userId: contractor.userId || cur.userId,
      name: contractor.name || cur.name,
      trade: contractor.trade || cur.trade,
      location: contractor.location || cur.location,
      avatarImage: contractor.avatarImage || cur.avatarImage,
      verified: contractor.verified ?? cur.verified,
    };
    writeCache(userId, list, { contractorId: contractor.id, isSaved: true });
    return;
  }

  const entry = toEntry(contractor);
  writeCache(userId, [entry, ...list], { contractorId: contractor.id, isSaved: true });
  void persistFollow(userId, entry, true);
}

/** Toggles the saved status. Returns true if the contractor is now saved. Updates the UI first. */
export function toggleSaveContractor(contractor: ContractorInput, userId?: string): boolean {
  const list = readCache(userId);
  const targetId = String(contractor.id);
  const targetUserId = contractor.userId ? String(contractor.userId) : null;
  const existing = list.find((item) => matches(item, targetId, targetUserId));

  if (existing) {
    writeCache(
      userId,
      list.filter((item) => !matches(item, targetId, targetUserId)),
      { contractorId: contractor.id, isSaved: false }
    );
    void persistFollow(userId, { ...existing, userId: existing.userId || targetUserId || undefined }, false);
    return false;
  }

  const entry = toEntry(contractor);
  writeCache(userId, [entry, ...list], { contractorId: contractor.id, isSaved: true });
  void persistFollow(userId, entry, true);
  return true;
}

export function removeSavedContractor(contractorId: string, userId?: string): void {
  const target = String(contractorId);
  const list = readCache(userId);
  const removed = list.filter((item) => matches(item, target, null));
  writeCache(
    userId,
    list.filter((item) => !matches(item, target, null)),
    { contractorId, isSaved: false }
  );
  removed.forEach((entry) => void persistFollow(userId, entry, false));
  if (removed.length === 0) void persistFollow(userId, toEntry({ id: target, name: "" }), false);
}

type FollowRow = { contractor_id: string; created_at: string };
type ContractorCardRow = {
  id: string;
  user_id: string;
  business_name: string | null;
  category: string | null;
  city: string | null;
  areas_served: string[] | null;
  years_experience: number | null;
  is_verified: boolean | null;
  public_profiles: { full_name: string | null; avatar_url: string | null } | null;
};

/** Replaces the cached list with the server copy. Safe to call often; returns the new list. */
export async function syncSavedContractors(userId: string): Promise<SavedContractor[] | null> {
  const { data: follows, error } = await supabase
    .from("contractor_follows")
    .select("contractor_id, created_at")
    .eq("follower_id", userId)
    .order("created_at", { ascending: false })
    .limit(1000);
  if (error || !follows) return null;

  const rows = follows as FollowRow[];
  const cards = new Map<string, ContractorCardRow>();
  for (let i = 0; i < rows.length; i += 150) {
    const chunk = rows.slice(i, i + 150).map((r) => r.contractor_id);
    const { data } = await supabase
      .from("contractor_profiles")
      .select(
        "id, user_id, business_name, category, city, areas_served, years_experience, is_verified, public_profiles!contractor_profiles_user_id_public_fkey(full_name, avatar_url)"
      )
      .in("id", chunk);
    ((data || []) as unknown as ContractorCardRow[]).forEach((c) => cards.set(c.id, c));
  }

  const previous = new Map(readCache(userId).map((c) => [String(c.id), c]));
  const list: SavedContractor[] = rows.map((r) => {
    const c = cards.get(r.contractor_id);
    const prev = previous.get(r.contractor_id);
    return {
      id: r.contractor_id,
      userId: c?.user_id || prev?.userId,
      name: sanitizeContractorName([c?.business_name, c?.public_profiles?.full_name, prev?.name], "Contractor"),
      trade: (c?.category ? String(c.category).replace(/_/g, " ") : "") || prev?.trade || "General Construction",
      location: c?.city || c?.areas_served?.[0] || prev?.location || "India",
      experience: c?.years_experience ? `${c.years_experience}+ Years` : prev?.experience || "Verified",
      rating: prev?.rating,
      avatarImage: c?.public_profiles?.avatar_url || prev?.avatarImage || "",
      verified: c?.is_verified ?? prev?.verified ?? false,
      savedAt: r.created_at,
    };
  });

  writeCache(userId, list, { synced: true });
  return list;
}
