# Phase 4 — Storage

Migration: `supabase/migrations/20261202400000_phase4_storage.sql` · Tests: `tests/security/phase4-storage.test.ts`

| Bucket | Public | Who can write | Limits |
|---|---|---|---|
| `contractor-uploads` (avatars, banners, portfolio, feed posts, project briefs) | yes (read by URL) | signed-in users, only `<their user id>/…`; update/delete own files (also legacy files they uploaded); admins all | 50 MB; images (no SVG), mp4/mov/webm/3gp, pdf, doc/docx, xls/xlsx |
| `kyc-docs` (government ID, business registration, supplier verification) | **no** | owner uploads into own folder; owner + admins read via signed URL (5 min) | 10 MB; jpeg/png/webp/heic/pdf |

- Listing `contractor-uploads` only shows your own folder. Public URLs still work for display.
- Anonymous uploads, cross-user overwrites (`upsert: true`) and cross-user deletes are gone.
- The DB stores **paths** for KYC files (`src/lib/kycStorage.ts`: `uploadKycDocument`, `getKycDocumentUrl`).

Code changes: every upload path now starts with the uploader's user id (feed posts, briefs, project
photos used `posts/<contractorId>/…`, `briefs/…`, `projects/<id>/…`). `upsert: true` was removed from
storage uploads. Supplier verification documents go to `kyc-docs`.

Contractor onboarding currently has **no ID-document upload** (both values were hardcoded to `""`). If you add
one back, use `uploadKycDocument(file, "govt-id")` and save the returned path to `contractor_kyc.govt_id_url`.

## Manual steps

1. After deploying migrations 3 and 4, move the existing documents (take a backup first):
   ```bash
   SUPABASE_URL=https://fulsknlolavjzutgafpr.supabase.co SUPABASE_SERVICE_ROLE_KEY=... \
     node scripts/storage/move-kyc-files.mjs                       # dry run
   node scripts/storage/move-kyc-files.mjs --apply                   # copy + update DB
   node scripts/storage/move-kyc-files.mjs --apply --delete-originals
   ```
2. Check the Storage dashboard for files sitting outside `<uuid>/` folders that look like ID documents
   (older app versions used arbitrary paths) and delete them.
3. The legacy buckets `avatars` and `portfolio` (referenced by the old purge code) should be checked for
   policies in the dashboard. This migration drops any policy mentioning them.

Rollback: `supabase/manual/rollback/phase4.sql` re-allows uploads at any path for signed-in users (old app versions).
