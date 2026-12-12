-- EMERGENCY ROLLBACK of 20261202400000_phase4_storage.sql (availability only).
-- Lets any signed-in user upload to contractor-uploads at any path again (old app
-- versions upload to posts/<id>/...). Does NOT restore anonymous writes, cross-user
-- deletes, or public access to kyc-docs.
DROP POLICY IF EXISTS "contractor-uploads: upload anywhere (rollback)" ON storage.objects;
CREATE POLICY "contractor-uploads: upload anywhere (rollback)"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'contractor-uploads');
