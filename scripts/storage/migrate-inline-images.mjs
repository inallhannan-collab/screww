#!/usr/bin/env node
/**
 * One-off: older app versions saved photos as base64 text inside database rows when an upload
 * failed. That text is ~33% bigger than the file and counts against the free 500 MB database.
 * This script uploads each one to `contractor-uploads/<owner>/migrated/<hash>.<ext>` and puts the
 * URL in its place.
 *
 *   SUPABASE_URL=https://<ref>.supabase.co SUPABASE_SERVICE_ROLE_KEY=... \
 *     node scripts/storage/migrate-inline-images.mjs           # dry run: counts and sizes
 *     node scripts/storage/migrate-inline-images.mjs --apply   # upload + update rows
 *
 * Safe to re-run: the file name is the content hash, and rows without base64 are skipped.
 * Take a backup first (Dashboard → Database → Backups, or the GitHub backup workflow).
 */
import { createClient } from "@supabase/supabase-js";
import { createHash } from "node:crypto";

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.");
  process.exit(1);
}
const APPLY = process.argv.includes("--apply");
const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

// table -> { id column, owner column (auth user id), columns that may hold images }
const TABLES = {
  profiles: { id: "id", owner: "id", cols: ["avatar_url"] },
  contractor_profiles: { id: "id", owner: "user_id", cols: null },
  contractor_portfolio: { id: "id", owner: null, cols: null },
  contractor_project_experiences: { id: "id", owner: null, cols: ["project_images"] },
  job_posts: { id: "id", owner: "homeowner_id", cols: ["description"] },
  supplier_profiles: { id: "id", owner: "user_id", cols: null },
  supplier_products: { id: "id", owner: null, cols: null },
};

const DATA_URL = /data:(image\/(?:png|jpe?g|webp|gif|avif));base64,([A-Za-z0-9+/=]+)/g;
const EXT = { "image/png": "png", "image/jpeg": "jpg", "image/jpg": "jpg", "image/webp": "webp", "image/gif": "gif", "image/avif": "avif" };

async function ownerFor(table, row) {
  const conf = TABLES[table];
  if (conf.owner && row[conf.owner]) return row[conf.owner];
  // contractor_id / supplier_id -> user_id
  if (row.contractor_id) {
    const { data } = await db.from("contractor_profiles").select("user_id").or(`id.eq.${row.contractor_id},user_id.eq.${row.contractor_id}`).maybeSingle();
    if (data?.user_id) return data.user_id;
  }
  if (row.supplier_id) {
    const { data } = await db.from("supplier_profiles").select("user_id").eq("id", row.supplier_id).maybeSingle();
    if (data?.user_id) return data.user_id;
  }
  return "unowned";
}

async function replaceInString(text, owner, stats) {
  let out = text;
  for (const m of [...text.matchAll(DATA_URL)]) {
    const [whole, mime, b64] = m;
    const bytes = Buffer.from(b64, "base64");
    const hash = createHash("sha256").update(bytes).digest("hex").slice(0, 24);
    const path = `${owner}/migrated/${hash}.${EXT[mime] || "bin"}`;
    stats.files += 1;
    stats.bytes += whole.length;
    if (APPLY) {
      const { error } = await db.storage
        .from("contractor-uploads")
        .upload(path, bytes, { contentType: mime, cacheControl: "31536000", upsert: true });
      if (error) throw new Error(`upload ${path}: ${error.message}`);
    }
    const publicUrl = db.storage.from("contractor-uploads").getPublicUrl(path).data.publicUrl;
    out = out.split(whole).join(publicUrl);
  }
  return out;
}

async function replaceDeep(value, owner, stats) {
  if (typeof value === "string") return value.includes(";base64,") ? replaceInString(value, owner, stats) : value;
  if (Array.isArray(value)) return Promise.all(value.map((v) => replaceDeep(v, owner, stats)));
  if (value && typeof value === "object") {
    const out = {};
    for (const [k, v] of Object.entries(value)) out[k] = await replaceDeep(v, owner, stats);
    return out;
  }
  return value;
}

const total = { rows: 0, files: 0, bytes: 0 };
for (const [table, conf] of Object.entries(TABLES)) {
  const stats = { rows: 0, files: 0, bytes: 0 };
  for (let from = 0; ; from += 200) {
    const { data, error } = await db.from(table).select("*").range(from, from + 199);
    if (error) {
      console.warn(`skip ${table}: ${error.message}`);
      break;
    }
    if (!data?.length) break;
    for (const row of data) {
      if (!JSON.stringify(row).includes(";base64,")) continue;
      const owner = await ownerFor(table, row);
      const cols = conf.cols ?? Object.keys(row).filter((c) => JSON.stringify(row[c] ?? "").includes(";base64,"));
      const patch = {};
      for (const c of cols) {
        if (!JSON.stringify(row[c] ?? "").includes(";base64,")) continue;
        patch[c] = await replaceDeep(row[c], owner, stats);
      }
      if (!Object.keys(patch).length) continue;
      stats.rows += 1;
      if (APPLY) {
        const { error: upErr } = await db.from(table).update(patch).eq(conf.id, row[conf.id]);
        if (upErr) console.error(`  ${table} ${row[conf.id]}: ${upErr.message}`);
      }
    }
    if (data.length < 200) break;
  }
  if (stats.files) {
    console.log(`${table}: ${stats.rows} row(s), ${stats.files} inline image(s), ${(stats.bytes / 1024 / 1024).toFixed(2)} MB of text`);
  }
  total.rows += stats.rows;
  total.files += stats.files;
  total.bytes += stats.bytes;
}
console.log(
  `${APPLY ? "Moved" : "Would move"} ${total.files} image(s) from ${total.rows} row(s), ${(total.bytes / 1024 / 1024).toFixed(2)} MB of database text.`,
);
if (!APPLY && total.files) console.log("Dry run. Re-run with --apply.");
