-- Phase 4: storage that fits the free plan (1 GB storage), idempotent.
--
-- 1. Bucket limits: photos are compressed in the browser (src/lib/mediaUpload.ts), so 20 MB covers
--    short videos; Office files and HEIC are no longer accepted (PDF only for documents).
-- 2. Per-user quota checked on every upload: 600 files / 150 MB in contractor-uploads,
--    30 files / 50 MB in kyc-docs. Existing files count; the new file's size is limited by the bucket.
-- 3. No overwriting: uploads always use new names (cached for a year), so the UPDATE policy goes.
-- 4. The database refuses NEW inline (base64) files in content tables. Rows that already contain
--    them can still be edited; scripts/storage/migrate-inline-images.mjs moves them to storage.
-- 5. storage_orphans(): files nobody references any more, for scripts/storage/cleanup-orphans.mjs.

-- 1. Buckets ------------------------------------------------------------------------------------
UPDATE storage.buckets
SET file_size_limit = 20 * 1024 * 1024,
    allowed_mime_types = ARRAY[
      'image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif',
      'video/mp4', 'video/webm', 'video/quicktime',
      'application/pdf'
    ]
WHERE id = 'contractor-uploads';

UPDATE storage.buckets
SET public = false,
    file_size_limit = 10 * 1024 * 1024,
    allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
WHERE id = 'kyc-docs';

-- 2. Quota --------------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.storage_upload_allowed(_bucket text)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  caller uuid := auth.uid();
  n bigint;
  bytes bigint;
  max_files bigint := CASE _bucket WHEN 'kyc-docs' THEN 30 ELSE 600 END;
  max_bytes bigint := CASE _bucket WHEN 'kyc-docs' THEN 50 ELSE 150 END * 1024 * 1024;
BEGIN
  IF caller IS NULL THEN
    RETURN false;
  END IF;
  IF public.has_role(caller, 'admin') THEN
    RETURN true;
  END IF;
  -- Only the caller's own objects are counted; nothing about other users is returned.
  SELECT count(*), COALESCE(sum(COALESCE((o.metadata->>'size')::bigint, 0)), 0)
  INTO n, bytes
  FROM storage.objects o
  WHERE o.bucket_id = _bucket AND o.owner_id = caller::text;
  RETURN n < max_files AND bytes < max_bytes;
END;
$$;
REVOKE ALL ON FUNCTION public.storage_upload_allowed(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.storage_upload_allowed(text) TO authenticated;

DROP POLICY IF EXISTS "contractor-uploads: upload into own folder" ON storage.objects;
CREATE POLICY "contractor-uploads: upload into own folder" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'contractor-uploads'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
    AND public.storage_upload_allowed('contractor-uploads')
  );

DROP POLICY IF EXISTS "kyc-docs: owner uploads own" ON storage.objects;
CREATE POLICY "kyc-docs: owner uploads own" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'kyc-docs'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
    AND public.storage_upload_allowed('kyc-docs')
  );

-- 3. No overwrites ------------------------------------------------------------------------------
DROP POLICY IF EXISTS "contractor-uploads: update own files" ON storage.objects;

-- 4. No new inline files ------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.reject_inline_files()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  marker constant text := ';base64,';
  new_txt text := to_jsonb(NEW)::text;
  old_txt text := CASE WHEN TG_OP = 'UPDATE' THEN to_jsonb(OLD)::text ELSE '' END;
BEGIN
  IF position(marker IN new_txt) = 0 THEN
    RETURN NEW;
  END IF;
  -- Only refuse when this write ADDS inline files, so rows with legacy data stay editable.
  IF (length(new_txt) - length(replace(new_txt, marker, ''))) > (length(old_txt) - length(replace(old_txt, marker, ''))) THEN
    RAISE EXCEPTION 'Files must be uploaded to storage, not saved inside the record'
      USING ERRCODE = '22023', HINT = 'Use uploadMedia() from src/lib/mediaUpload.ts';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.reject_inline_files() FROM PUBLIC, anon, authenticated;

DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'profiles', 'contractor_profiles', 'contractor_portfolio', 'contractor_project_experiences',
    'contractor_reviews', 'job_posts', 'supplier_profiles', 'supplier_products', 'supplier_reviews',
    'feed_post_comments', 'project_requests'
  ] LOOP
    IF to_regclass('public.' || t) IS NOT NULL THEN
      EXECUTE format('DROP TRIGGER IF EXISTS reject_inline_files ON public.%I', t);
      EXECUTE format(
        'CREATE TRIGGER reject_inline_files BEFORE INSERT OR UPDATE ON public.%I '
        'FOR EACH ROW EXECUTE FUNCTION public.reject_inline_files()', t);
    END IF;
  END LOOP;
END $$;

-- 5. Orphans ------------------------------------------------------------------------------------
-- Objects in contractor-uploads that no row in any public table mentions, older than _min_age.
-- A thumbnail (<name>_thumb.webp) counts as used when its full-size image is used.
CREATE OR REPLACE FUNCTION public.storage_orphans(_min_age interval DEFAULT interval '14 days', _limit integer DEFAULT 1000)
RETURNS TABLE (name text, size_bytes bigint, created_at timestamptz)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  t record;
BEGIN
  -- Service role only (see the grants below). Belt and braces: refuse signed-in callers.
  IF auth.uid() IS NOT NULL THEN
    RAISE EXCEPTION 'Not allowed' USING ERRCODE = '42501';
  END IF;

  CREATE TEMP TABLE IF NOT EXISTS pg_temp.storage_refs (path text PRIMARY KEY) ON COMMIT DROP;
  TRUNCATE pg_temp.storage_refs;

  FOR t IN SELECT c.relname FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
           WHERE n.nspname = 'public' AND c.relkind = 'r' AND c.relname <> 'auth_rate_events' LOOP
    EXECUTE format(
      'INSERT INTO pg_temp.storage_refs (path)
       SELECT DISTINCT replace(m[1], ''%%20'', '' '')
       FROM public.%I r, regexp_matches(to_jsonb(r)::text, ''contractor-uploads/([A-Za-z0-9/._%%~-]+)'', ''g'') m
       ON CONFLICT DO NOTHING', t.relname);
  END LOOP;

  RETURN QUERY
  SELECT o.name, COALESCE((o.metadata->>'size')::bigint, 0), o.created_at
  FROM storage.objects o
  WHERE o.bucket_id = 'contractor-uploads'
    AND o.created_at < now() - _min_age
    AND NOT EXISTS (SELECT 1 FROM pg_temp.storage_refs r WHERE r.path = o.name)
    AND NOT EXISTS (
      SELECT 1 FROM pg_temp.storage_refs r
      WHERE o.name ~ '_thumb\.(webp|jpg)$'
        AND r.path = regexp_replace(o.name, '_thumb\.(webp|jpg)$', '.\1')
    )
  ORDER BY o.created_at
  LIMIT GREATEST(1, LEAST(_limit, 5000));
END;
$$;
REVOKE ALL ON FUNCTION public.storage_orphans(interval, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.storage_orphans(interval, integer) TO service_role;

-- Per-user usage, for the admin dashboard and for support questions ("why can't I upload?").
CREATE OR REPLACE FUNCTION public.my_storage_usage()
RETURNS TABLE (bucket text, files bigint, bytes bigint, max_files bigint, max_bytes bigint)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT b.id,
         count(o.id),
         COALESCE(sum(COALESCE((o.metadata->>'size')::bigint, 0)), 0)::bigint,
         CASE b.id WHEN 'kyc-docs' THEN 30 ELSE 600 END::bigint,
         (CASE b.id WHEN 'kyc-docs' THEN 50 ELSE 150 END * 1024 * 1024)::bigint
  FROM storage.buckets b
  LEFT JOIN storage.objects o ON o.bucket_id = b.id AND o.owner_id = auth.uid()::text
  WHERE auth.uid() IS NOT NULL AND b.id IN ('contractor-uploads', 'kyc-docs')
  GROUP BY b.id
$$;
REVOKE ALL ON FUNCTION public.my_storage_usage() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.my_storage_usage() TO authenticated;
