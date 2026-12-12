#!/usr/bin/env node
/**
 * One-off: move existing identity / verification documents out of the PUBLIC
 * `contractor-uploads` bucket into the PRIVATE `kyc-docs` bucket and store the
 * object path (not a URL) in the database.
 *
 *   SUPABASE_URL=https://<ref>.supabase.co SUPABASE_SERVICE_ROLE_KEY=... \
 *     node scripts/storage/move-kyc-files.mjs            # dry run: prints what would move
 *     node scripts/storage/move-kyc-files.mjs --apply    # copy + update DB
 *     node scripts/storage/move-kyc-files.mjs --apply --delete-originals
 *
 * Covers contractor_kyc.govt_id_url, contractor_kyc.business_registration_url and
 * supplier_profiles.verification_docs_url. Safe to re-run (rows already holding a
 * path are skipped). Run AFTER migrations 20261202300000 and 20261202400000.
 * Take a backup first.
 */
import { createClient } from "@supabase/supabase-js";

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.");
  process.exit(1);
}
const APPLY = process.argv.includes("--apply");
const DELETE = process.argv.includes("--delete-originals");
const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

const PUBLIC_MARKER = "/storage/v1/object/public/contractor-uploads/";

function sourcePath(value) {
  if (typeof value !== "string" || !value.includes(PUBLIC_MARKER)) return null;
  return decodeURIComponent(value.split(PUBLIC_MARKER)[1].split("?")[0]);
}

async function moveOne(userId, value, kind) {
  const src = sourcePath(value);
  if (!src) return null;
  const dest = `${userId}/${kind}/legacy_${src.split("/").pop()}`;
  console.log(`${APPLY ? "MOVE" : "would move"}  contractor-uploads/${src}  ->  kyc-docs/${dest}`);
  if (!APPLY) return null;

  const { data: blob, error: dlErr } = await db.storage.from("contractor-uploads").download(src);
  if (dlErr) {
    console.warn(`  ! download failed (${dlErr.message}); leaving row unchanged`);
    return null;
  }
  const { error: upErr } = await db.storage.from("kyc-docs").upload(dest, blob, { upsert: true, contentType: blob.type });
  if (upErr) {
    console.warn(`  ! upload failed (${upErr.message}); leaving row unchanged`);
    return null;
  }
  return { dest, src };
}

async function finish(moved) {
  if (moved && DELETE) {
    const { error } = await db.storage.from("contractor-uploads").remove([moved.src]);
    if (error) console.warn(`  ! could not delete original ${moved.src}: ${error.message}`);
  }
}

let count = 0;

const { data: kycRows, error: kycErr } = await db
  .from("contractor_kyc")
  .select("user_id, govt_id_url, business_registration_url");
if (kycErr) throw kycErr;
for (const row of kycRows) {
  const updates = {};
  const a = await moveOne(row.user_id, row.govt_id_url, "govt-id");
  if (a) updates.govt_id_url = a.dest;
  const b = await moveOne(row.user_id, row.business_registration_url, "business-registration");
  if (b) updates.business_registration_url = b.dest;
  if (Object.keys(updates).length) {
    const { error } = await db.from("contractor_kyc").update(updates).eq("user_id", row.user_id);
    if (error) console.warn(`  ! DB update failed for ${row.user_id}: ${error.message}`);
    else {
      count += Object.keys(updates).length;
      await finish(a);
      await finish(b);
    }
  }
}

const { data: suppliers, error: supErr } = await db.from("supplier_profiles").select("id, user_id, verification_docs_url");
if (supErr) throw supErr;
for (const row of suppliers) {
  const m = await moveOne(row.user_id, row.verification_docs_url, "supplier-verification");
  if (m) {
    const { error } = await db.from("supplier_profiles").update({ verification_docs_url: m.dest }).eq("id", row.id);
    if (error) console.warn(`  ! DB update failed for supplier ${row.id}: ${error.message}`);
    else {
      count += 1;
      await finish(m);
    }
  }
}

console.log(APPLY ? `Done: ${count} document(s) moved.` : "Dry run complete. Re-run with --apply.");
