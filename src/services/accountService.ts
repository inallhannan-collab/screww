/**
 * Account deletion and data export (Play Store and DPDP Act requirements).
 */
import { supabase } from "@/integrations/supabase/client";

const BUCKETS = ["contractor-uploads", "kyc-docs"] as const;

/** Every file under `<uid>/` in a bucket (two levels: <uid>/<folder>/<file>). */
async function listOwnFiles(bucket: string, uid: string): Promise<string[]> {
  const paths: string[] = [];
  const top = await supabase.storage.from(bucket).list(uid, { limit: 1000 });
  for (const entry of top.data || []) {
    // Folders come back without an id.
    if (entry.id) {
      paths.push(`${uid}/${entry.name}`);
      continue;
    }
    for (let offset = 0; offset < 20000; offset += 1000) {
      const { data } = await supabase.storage.from(bucket).list(`${uid}/${entry.name}`, { limit: 1000, offset });
      const files = (data || []).filter((f) => f.id);
      files.forEach((f) => paths.push(`${uid}/${entry.name}/${f.name}`));
      if (!data || data.length < 1000) break;
    }
  }
  return paths;
}

/** Deletes the user's uploaded files. Best effort: the weekly orphan cleanup removes anything left. */
export async function deleteOwnFiles(uid: string): Promise<number> {
  let removed = 0;
  for (const bucket of BUCKETS) {
    try {
      const paths = await listOwnFiles(bucket, uid);
      for (let i = 0; i < paths.length; i += 100) {
        const { data } = await supabase.storage.from(bucket).remove(paths.slice(i, i + 100));
        removed += data?.length ?? 0;
      }
    } catch (e) {
      console.warn(`Could not delete files in ${bucket}:`, e);
    }
  }
  return removed;
}

/**
 * Permanently deletes the signed-in user's account: files first (while still signed in), then all
 * rows and the login itself in one database transaction (delete_user_account). Throws if the
 * database step fails, so the UI never claims a deletion that did not happen.
 */
export async function deleteMyAccount(uid: string): Promise<void> {
  await deleteOwnFiles(uid);
  const { error } = await supabase.rpc("delete_user_account", { target_user_id: uid });
  if (error) throw new Error(error.message || "Account deletion failed");
}

/** A 10-digit Indian mobile number (optionally with 91 / +91 in front) or an email address. */
export function isValidDeletionIdentifier(value: string): boolean {
  const v = value.trim();
  if (/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v)) return true;
  return /^(91)?[6-9]\d{9}$/.test(v.replace(/\D/g, ""));
}

/**
 * Files a deletion request from the web form (works signed out). Throws when it was not filed,
 * so the page never says "received" for a request that was lost.
 */
export async function requestAccountDeletion(identifier: string, role: string, reason: string): Promise<void> {
  const { error } = await supabase.rpc("request_account_deletion" as never, {
    p_identifier: identifier.trim(),
    p_role: role,
    p_reason: reason.trim(),
  } as never);
  if (error) throw new Error(error.message || "Request failed");
}

/** Downloads everything stored about the user as a JSON file. */
export async function downloadMyData(): Promise<void> {
  const { data, error } = await supabase.rpc("export_my_data");
  if (error) throw new Error(error.message || "Export failed");
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `screww-my-data-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Removes this device's cached copies of the account (after deletion). */
export function clearLocalAccountData(uid: string): void {
  try {
    [
      "screww_contractor_profile",
      "screww_profile_views",
      "screww_app_notifications",
      "screww_support_tickets",
      "screww_bug_reports",
      "screww_saved_contractors",
      "screww_saved_feed_posts",
      "screww_contractor_pending_draft",
      "screww_last_view_logged",
    ].forEach((k) => localStorage.removeItem(k));
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const key = localStorage.key(i);
      if (key && (key.startsWith("screww_notifications") || key.includes(uid))) localStorage.removeItem(key);
    }
  } catch {
    /* storage unavailable */
  }
}
