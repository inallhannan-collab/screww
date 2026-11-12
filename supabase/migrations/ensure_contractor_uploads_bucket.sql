-- =========================================================================
-- SCREWW PLATFORM: ENSURE CONTRACTOR-UPLOADS STORAGE BUCKET & RLS POLICIES
-- =========================================================================
-- Purpose: Guarantees the 'contractor-uploads' bucket exists, is set to PUBLIC,
-- and allows authenticated contractors/homeowners and guests to upload and view media.
--
-- HOW TO RUN:
-- 1. Go to Supabase Dashboard -> https://supabase.com/dashboard/project/fulsknlolavjzutgafpr/sql
-- 2. Click "New Query", paste this entire script, and click "Run".
-- =========================================================================

-- 1. Ensure the bucket exists and is marked public with 50MB limit
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'contractor-uploads',
  'contractor-uploads',
  true,
  52428800, -- 50 MB
  ARRAY['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif', 'image/svg+xml', 'application/pdf']
)
ON CONFLICT (id) DO UPDATE 
SET public = true,
    file_size_limit = 52428800;

-- 2. Allow Public Read Access (Essential so images render in feeds, profiles, and shared posts)
DROP POLICY IF EXISTS "Public can read uploads" ON storage.objects;
DROP POLICY IF EXISTS "Public Read Access" ON storage.objects;
CREATE POLICY "Public Read Access"
ON storage.objects FOR SELECT
USING (bucket_id = 'contractor-uploads');

-- 3. Allow Upload Access (Allows authenticated users and onboarding signups to upload)
DROP POLICY IF EXISTS "Authenticated users can upload" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated Upload Access" ON storage.objects;
DROP POLICY IF EXISTS "Universal Upload Access" ON storage.objects;
CREATE POLICY "Universal Upload Access"
ON storage.objects FOR INSERT
TO authenticated, anon
WITH CHECK (bucket_id = 'contractor-uploads');

-- 4. Allow Update Access
DROP POLICY IF EXISTS "Authenticated Update Access" ON storage.objects;
DROP POLICY IF EXISTS "Universal Update Access" ON storage.objects;
CREATE POLICY "Universal Update Access"
ON storage.objects FOR UPDATE
TO authenticated, anon
USING (bucket_id = 'contractor-uploads');

-- 5. Allow Delete Access
DROP POLICY IF EXISTS "Users can delete own uploads" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated Delete Access" ON storage.objects;
CREATE POLICY "Authenticated Delete Access"
ON storage.objects FOR DELETE
TO authenticated
USING (bucket_id = 'contractor-uploads');
