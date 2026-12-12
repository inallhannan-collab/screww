# Phase 4: storage on the free plan

Free Supabase gives 1 GB of storage and 500 MB of database. Before this phase a single phone photo (3–6 MB) went up as-is, any upload could be 50 MB, Office files were allowed, and a failed upload was saved as base64 **inside the database**.

## What changed

**One upload path: `src/lib/mediaUpload.ts`** (`uploadMedia(file, kind)`)
- Photos are re-encoded to WebP in the browser, sized for their use: 512 px for avatars and logos, 1600 px for posts, banners, portfolio and projects. A typical phone photo drops to 150–400 KB.
- Re-encoding also drops EXIF, so a photo of a site no longer carries the GPS position of the person's home.
- Posts, portfolio, projects, products and briefs also get a 480 px `_thumb.webp`. The feed uses it on small screens (`srcSet`), and upload previews use it. Older photos fall back to the full image. Supabase's own image resizing is a paid feature.
- File names are new on every upload and cached for a year, which cuts egress.
- On failure the user sees a clear message ("You have reached your storage limit…", "Videos must be under 20 MB"). Nothing falls back to base64 any more. Removed from: the profile modal, contractor dashboard, contractor onboarding, both feed composers, job briefs (new and edit), project experiences, the supplier dashboard and supplier onboarding.

**Database (`supabase/migrations/20261210300000_storage_limits.sql`)**

| | Before | After |
|---|---|---|
| `contractor-uploads` max file | 50 MB | 20 MB (photos arrive compressed; short videos) |
| Allowed types | images incl. HEIC, video incl. 3gp, PDF, Word, Excel | jpeg/png/webp/gif/avif, mp4/webm/mov, PDF |
| Per-user quota | none | 600 files **and** 150 MB (`contractor-uploads`); 30 files and 50 MB (`kyc-docs`); admins exempt |
| Overwriting files | allowed (own files) | not allowed (no UPDATE policy) |
| Base64 in rows | possible | refused on insert/update by `reject_inline_files` trigger, which adds nothing to rows that already had it |
| Orphans | stayed forever | `storage_orphans()` lists unreferenced files older than 14 days; `scripts/storage/cleanup-orphans.mjs` deletes them (weekly report in GitHub Actions) |

Users can see their usage via `rpc('my_storage_usage')`.

**Pickers:** the document picker in posts and the brief upload now accept PDF only. Word and Excel files in a public bucket are a common malware carrier, and PDFs cover the use.

## Things to know

- **HEIC (iPhone photos)**: browsers other than Safari cannot decode HEIC, so `uploadMedia` asks for JPG/PNG. On Android the camera saves JPEG, so this only affects iPhone users on non-Safari browsers.
- The quota counts files by `owner_id`, which Supabase sets to the uploader.
- Thumbnails count against the quota. 600 files is about 300 photos.
- Old app versions upload full-size photos and can hit the 20 MB limit with large videos. That is fine.

## Manual steps (production)

After the migrations are applied:
```bash
export SUPABASE_URL=https://fulsknlolavjzutgafpr.supabase.co
export SUPABASE_SERVICE_ROLE_KEY=...        # Dashboard → Project Settings → API (never commit it)
node scripts/storage/migrate-inline-images.mjs           # dry run: shows how much base64 is in the DB
node scripts/storage/migrate-inline-images.mjs --apply   # moves it to storage (backup first)
node scripts/storage/cleanup-orphans.mjs                 # report
node scripts/storage/cleanup-orphans.mjs --apply         # delete unreferenced files older than 14 days
```
Then check Dashboard → Database → "Database size" and Storage → "Usage".

## How to test

- `bash scripts/test-security-local.sh`: `phase4-storage` and `phase4b-storage-limits` (type and size limits, no overwrite, no base64, orphan finder).
- Quota, checked in SQL (rolled back). Fake 600 objects for a non-admin user and `storage_upload_allowed('contractor-uploads')` turns false; the same happens with one 150 MB object:
  ```sql
  BEGIN;
  SELECT set_config('request.jwt.claims', json_build_object('sub', '<user id>', 'role', 'authenticated')::text, true);
  INSERT INTO storage.objects (bucket_id, name, owner_id, metadata)
    SELECT 'contractor-uploads', '<user id>/fake/' || g, '<user id>', '{"size": 1000}' FROM generate_series(1, 600) g;
  SET LOCAL ROLE authenticated;
  SELECT public.storage_upload_allowed('contractor-uploads');   -- false
  ROLLBACK;
  ```
- By hand: post a phone photo in the feed, then check in Storage that the file is a `.webp` of a few hundred KB with a `_thumb.webp` next to it.

## Roll back

`UPDATE storage.buckets SET file_size_limit = 52428800, allowed_mime_types = NULL WHERE id = 'contractor-uploads';` and re-create the two INSERT policies without `storage_upload_allowed(...)` (definitions in `supabase/migrations/20261202000000_baseline.sql`). `DROP TRIGGER reject_inline_files ON <table>` for each table. The frontend helper can stay either way.
