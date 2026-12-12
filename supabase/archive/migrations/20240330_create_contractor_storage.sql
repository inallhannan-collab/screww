-- Ensure the storage bucket exists for contractor professional media
INSERT INTO storage.buckets (id, name, public)
VALUES ('contractor-uploads', 'contractor-uploads', true)
ON CONFLICT (id) DO NOTHING;

-- Policies for the bucket
-- 1. Allow public to read images (for profiles and marketplace)
CREATE POLICY "Public Read Access"
ON storage.objects FOR SELECT
USING (bucket_id = 'contractor-uploads');

-- 2. Allow authenticated users to upload their own images
CREATE POLICY "Authenticated Upload Access"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (bucket_id = 'contractor-uploads' AND (storage.foldername(name))[1] = auth.uid()::text);

-- 3. Allow users to update/delete their own images
CREATE POLICY "Authenticated Update Access"
ON storage.objects FOR UPDATE
TO authenticated
USING (bucket_id = 'contractor-uploads' AND (storage.foldername(name))[1] = auth.uid()::text);

CREATE POLICY "Authenticated Delete Access"
ON storage.objects FOR DELETE
TO authenticated
USING (bucket_id = 'contractor-uploads' AND (storage.foldername(name))[1] = auth.uid()::text);
