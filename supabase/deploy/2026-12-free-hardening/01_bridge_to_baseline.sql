-- Run AFTER the six files in supabase/deploy/2026-12-security-hardening/ and BEFORE
--   npx supabase migration repair --status applied 20261202000000
--
-- Production was built by pasting scripts into the SQL editor, and one of them never ran there:
-- job_posts has no "visibility" column. supabase/migrations/20261202000000_baseline.sql has it, and
-- 20261210400000_integrity_and_maintenance.sql checks it, so db push would stop half-way without it.
-- Found by loading production's schema dump into a local database, running the six December files,
-- and comparing the result with a database built from the baseline. This was the only missing piece.
-- (Production also has two extras the baseline lacks: supplier_materials.category and the
-- rls_auto_enable() event-trigger function from the dashboard's "auto-enable RLS" option. Both are
-- harmless and are left alone.)
--
-- Idempotent: safe to run more than once. No data is changed.

ALTER TABLE public.job_posts ADD COLUMN IF NOT EXISTS visibility text DEFAULT 'public';
GRANT SELECT (visibility) ON public.job_posts TO anon, authenticated;

-- Check: must return one row: visibility | text | 'public'::text
SELECT column_name, data_type, column_default
FROM information_schema.columns
WHERE table_schema = 'public' AND table_name = 'job_posts' AND column_name = 'visibility';
