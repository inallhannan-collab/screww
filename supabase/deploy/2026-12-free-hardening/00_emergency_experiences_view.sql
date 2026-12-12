-- EMERGENCY (run now, safe at any time, idempotent, no frontend change needed).
--
-- public_contractor_project_experiences is a simple (auto-updatable) view owned by postgres, and
-- Supabase's default privileges granted INSERT/UPDATE/DELETE on it to anon and authenticated.
-- Because the view runs with its owner's rights, RLS on the base table is skipped: anyone with the
-- public anon key can edit or delete every contractor's project history through
--   PATCH/DELETE /rest/v1/public_contractor_project_experiences
-- The app only ever reads this view.

REVOKE ALL ON public.public_contractor_project_experiences FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.public_contractor_project_experiences TO anon, authenticated;
-- Run as the caller: the base table's public-read policy and column grants (no client_phone) apply.
ALTER VIEW public.public_contractor_project_experiences SET (security_invoker = true);

-- Check: both must return false.
SELECT has_table_privilege('anon', 'public.public_contractor_project_experiences', 'UPDATE') AS anon_can_update,
       has_table_privilege('anon', 'public.public_contractor_project_experiences', 'DELETE') AS anon_can_delete;
