-- EMERGENCY ROLLBACK of 20261202300000_phase3_data_exposure.sql
-- Re-exposes personal data (profiles world-readable, KYC back on the public table).
-- Use only to get the old frontend working again; re-apply phase 3 as soon as possible.
-- Does NOT re-open any of the write holes closed in phase 1.

ALTER TABLE public.contractor_profiles ADD COLUMN IF NOT EXISTS aadhar_number text DEFAULT '';
ALTER TABLE public.contractor_profiles ADD COLUMN IF NOT EXISTS govt_id_url text DEFAULT '';
ALTER TABLE public.contractor_profiles ADD COLUMN IF NOT EXISTS business_registration_url text DEFAULT '';
ALTER TABLE public.contractor_profiles ADD COLUMN IF NOT EXISTS reference_details text DEFAULT '';

UPDATE public.contractor_profiles cp SET
  aadhar_number = COALESCE(k.aadhar_number, ''),
  govt_id_url = COALESCE(k.govt_id_url, ''),
  business_registration_url = COALESCE(k.business_registration_url, ''),
  reference_details = COALESCE(k.reference_details, '')
FROM public.contractor_kyc k
WHERE k.user_id = cp.user_id;

DROP TRIGGER IF EXISTS contractor_profiles_extract_private ON public.contractor_profiles;

-- reads as before phase 3
GRANT SELECT ON TABLE public.profiles TO anon, authenticated;
DROP POLICY IF EXISTS "profiles: read (rollback)" ON public.profiles;
CREATE POLICY "profiles: read (rollback)" ON public.profiles FOR SELECT TO anon, authenticated USING (true);
GRANT SELECT ON TABLE public.job_posts TO anon, authenticated;
GRANT SELECT ON TABLE public.supplier_profiles TO anon, authenticated;
GRANT SELECT ON TABLE public.contractor_project_experiences TO anon, authenticated;
GRANT INSERT ON TABLE public.notifications TO authenticated;
DROP POLICY IF EXISTS "notifications: insert (rollback)" ON public.notifications;
CREATE POLICY "notifications: insert (rollback)" ON public.notifications FOR INSERT TO authenticated WITH CHECK (auth.uid() IS NOT NULL);
