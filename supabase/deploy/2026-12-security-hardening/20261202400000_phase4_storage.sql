-- =============================================================================
-- PHASE 4 — storage
-- =============================================================================
-- contractor-uploads (public media: avatars, banners, portfolio, feed posts, briefs)
--   * write/update/delete only inside your own folder  <auth.uid()>/...
--     (delete/update also allowed for objects you uploaded before this change)
--   * no anonymous writes; listing limited to your own folder (public URLs still work)
--   * size + MIME limits
-- kyc-docs (PRIVATE: government ID, business registration, supplier verification)
--   * owner uploads/reads own folder, admins read all; served via short-lived signed URLs
-- Idempotent.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Buckets
-- ---------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'contractor-uploads', 'contractor-uploads', true, 52428800,
  ARRAY[
    'image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif', 'image/heic', 'image/heif',
    'video/mp4', 'video/quicktime', 'video/webm', 'video/3gpp',
    'application/pdf',
    'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  ]
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;
-- note: image/svg+xml is deliberately NOT allowed (stored XSS via public URL)

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('kyc-docs', 'kyc-docs', false, 10485760,
        ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'application/pdf'])
ON CONFLICT (id) DO UPDATE SET
  public = false,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- ---------------------------------------------------------------------------
-- Remove every existing policy that touches these buckets (names vary per DB)
-- ---------------------------------------------------------------------------
DO $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT policyname FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects'
      AND (
        COALESCE(qual, '') ~ '(contractor-uploads|kyc-docs|avatars|portfolio)'
        OR COALESCE(with_check, '') ~ '(contractor-uploads|kyc-docs|avatars|portfolio)'
        OR policyname IN ('Public Read Access', 'Public can read uploads', 'Universal Upload Access',
                          'Universal Update Access', 'Authenticated Delete Access', 'Allow Full Storage Delete',
                          'Authenticated users can upload', 'Users can delete own uploads')
      )
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON storage.objects', r.policyname);
  END LOOP;
END $$;

-- ---------------------------------------------------------------------------
-- contractor-uploads
-- ---------------------------------------------------------------------------
CREATE POLICY "contractor-uploads: list own folder"
  ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'contractor-uploads'
         AND ((storage.foldername(name))[1] = auth.uid()::text OR owner_id = auth.uid()::text));

CREATE POLICY "contractor-uploads: upload into own folder"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'contractor-uploads' AND (storage.foldername(name))[1] = auth.uid()::text);

CREATE POLICY "contractor-uploads: update own files"
  ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'contractor-uploads'
         AND ((storage.foldername(name))[1] = auth.uid()::text OR owner_id = auth.uid()::text))
  WITH CHECK (bucket_id = 'contractor-uploads' AND (storage.foldername(name))[1] = auth.uid()::text);

CREATE POLICY "contractor-uploads: delete own files"
  ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'contractor-uploads'
         AND ((storage.foldername(name))[1] = auth.uid()::text OR owner_id = auth.uid()::text));

CREATE POLICY "contractor-uploads: admins manage"
  ON storage.objects FOR ALL TO authenticated
  USING (bucket_id = 'contractor-uploads' AND public.has_role(auth.uid(), 'admin'))
  WITH CHECK (bucket_id = 'contractor-uploads' AND public.has_role(auth.uid(), 'admin'));

-- ---------------------------------------------------------------------------
-- kyc-docs (private)
-- ---------------------------------------------------------------------------
CREATE POLICY "kyc-docs: owner reads own"
  ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'kyc-docs' AND (storage.foldername(name))[1] = auth.uid()::text);

CREATE POLICY "kyc-docs: owner uploads own"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'kyc-docs' AND (storage.foldername(name))[1] = auth.uid()::text);

CREATE POLICY "kyc-docs: owner deletes own"
  ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'kyc-docs' AND (storage.foldername(name))[1] = auth.uid()::text);

CREATE POLICY "kyc-docs: admins read"
  ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'kyc-docs' AND public.has_role(auth.uid(), 'admin'));
