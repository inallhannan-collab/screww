#!/usr/bin/env node
/**
 * Deletes files in `contractor-uploads` that no database row mentions any more (deleted posts,
 * replaced avatars, abandoned drafts). Keeps the free 1 GB of storage from filling up.
 *
 *   SUPABASE_URL=https://<ref>.supabase.co SUPABASE_SERVICE_ROLE_KEY=... \
 *     node scripts/storage/cleanup-orphans.mjs                 # report only
 *     node scripts/storage/cleanup-orphans.mjs --apply         # delete them
 *     node scripts/storage/cleanup-orphans.mjs --min-age-days=30 --apply
 *
 * The list comes from public.storage_orphans() (migration 20261210300000), which scans every
 * public table for "contractor-uploads/<path>" and only returns files older than --min-age-days
 * (default 14), so in-progress drafts are never touched. kyc-docs is never cleaned.
 * Runs weekly from .github/workflows/maintenance.yml (report only unless started by hand with apply).
 */
import { createClient } from "@supabase/supabase-js";

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.");
  process.exit(1);
}
const APPLY = process.argv.includes("--apply");
const ageArg = process.argv.find((a) => a.startsWith("--min-age-days="));
const MIN_AGE_DAYS = Math.max(7, Number(ageArg?.split("=")[1] ?? 14) || 14);
const MAX_DELETE = 2000; // per run; a bigger number usually means something is wrong

const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

const { data, error } = await db.rpc("storage_orphans", { _min_age: `${MIN_AGE_DAYS} days`, _limit: MAX_DELETE });
if (error) {
  console.error("storage_orphans failed:", error.message);
  process.exit(1);
}
const orphans = data ?? [];
const bytes = orphans.reduce((s, o) => s + Number(o.size_bytes || 0), 0);
console.log(`${orphans.length} unreferenced file(s) older than ${MIN_AGE_DAYS} days, ${(bytes / 1024 / 1024).toFixed(1)} MB.`);
for (const o of orphans.slice(0, 20)) console.log(`  ${o.created_at}  ${o.name}`);
if (orphans.length > 20) console.log(`  ... and ${orphans.length - 20} more`);

if (!APPLY) {
  console.log("Report only. Re-run with --apply to delete.");
  process.exit(0);
}
if (orphans.length >= MAX_DELETE) {
  console.error(`Refusing to delete ${MAX_DELETE}+ files in one run. Check the list, then run again.`);
  process.exit(1);
}

let deleted = 0;
for (let i = 0; i < orphans.length; i += 100) {
  const batch = orphans.slice(i, i + 100).map((o) => o.name);
  const { error: rmError } = await db.storage.from("contractor-uploads").remove(batch);
  if (rmError) {
    console.error("Delete failed:", rmError.message);
    process.exit(1);
  }
  deleted += batch.length;
}
console.log(`Deleted ${deleted} file(s), freed ${(bytes / 1024 / 1024).toFixed(1)} MB.`);
