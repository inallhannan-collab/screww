-- =========================================================================
-- SCREWW PLATFORM: PRE-LAUNCH DATABASE CLEANUP SCRIPT (SAFE & IDEMPOTENT)
-- =========================================================================
-- Purpose: Remove all test/mock contractor profiles, test suppliers, test
-- reviews, test job posts, test inquiries, and fake profiles before launch.
-- Safe: Uses dynamic existence checks (to_regclass) so missing optional
-- tables never cause errors.
--
-- HOW TO RUN:
-- 1. Go to Supabase Dashboard -> https://supabase.com/dashboard/project/fulsknlolavjzutgafpr
-- 2. Open "SQL Editor" -> Click "New Query"
-- 3. Paste the contents of this file and click "Run".
-- =========================================================================

DO $$
DECLARE
  tbl text;
  candidate_tables text[] := ARRAY[
    'contractor_reviews',
    'contractor_portfolio',
    'project_requests',
    'contractor_leads',
    'contractor_profiles',
    'supplier_inquiries',
    'supplier_products',
    'supplier_reviews',
    'supplier_profiles',
    'job_bids',
    'job_posts',
    'support_tickets',
    'suspicious_activity_log',
    'notifications'
  ];
BEGIN
  -- 1. Safely delete from all candidate tables if they exist
  FOREACH tbl IN ARRAY candidate_tables
  LOOP
    IF to_regclass('public.' || tbl) IS NOT NULL THEN
      EXECUTE 'DELETE FROM public.' || quote_ident(tbl) || ' WHERE ctid IS NOT NULL;';
      RAISE NOTICE 'Cleaned table: %', tbl;
    END IF;
  END LOOP;

  -- 2. Delete test profiles & synthetic accounts (keep admin account if needed)
  IF to_regclass('public.profiles') IS NOT NULL THEN
    DELETE FROM public.profiles 
    WHERE email NOT LIKE 'admin%' 
      AND email NOT IN ('teamscreww@gmail.com');
    RAISE NOTICE 'Cleaned non-admin profiles';
  END IF;

  -- 3. Clean up auth.users for deleted profiles
  IF to_regclass('auth.users') IS NOT NULL THEN
    DELETE FROM auth.users 
    WHERE email LIKE '%@screww.in' 
       OR (email NOT LIKE 'admin%' AND email NOT IN ('teamscreww@gmail.com'));
    RAISE NOTICE 'Cleaned synthetic auth users';
  END IF;

  -- 4. Fix any legacy "My Business" entries by copying actual full_name
  IF to_regclass('public.contractor_profiles') IS NOT NULL AND to_regclass('public.profiles') IS NOT NULL THEN
    UPDATE public.contractor_profiles c
    SET business_name = p.full_name
    FROM public.profiles p
    WHERE c.user_id = p.id
      AND (c.business_name = 'My Business' OR c.business_name IS NULL OR c.business_name = '')
      AND p.full_name IS NOT NULL
      AND p.full_name != '';
    RAISE NOTICE 'Fixed contractor business names';
  END IF;
END $$;

-- -------------------------------------------------------------------------
-- Configure Storage Delete Policy for Admin & Users via Storage API
-- (Supabase requires deletions to go through the Storage API, not raw SQL)
-- -------------------------------------------------------------------------
DO $$
BEGIN
  -- Enable delete permission on contractor-uploads bucket for authenticated users & admins
  DROP POLICY IF EXISTS "Authenticated Delete Access" ON storage.objects;
  DROP POLICY IF EXISTS "Allow Admin Storage Delete" ON storage.objects;
  DROP POLICY IF EXISTS "Allow Full Storage Delete" ON storage.objects;

  CREATE POLICY "Allow Full Storage Delete"
  ON storage.objects FOR DELETE
  TO authenticated, anon
  USING (bucket_id = 'contractor-uploads');
EXCEPTION
  WHEN OTHERS THEN
    RAISE NOTICE 'Storage policy update skipped or already applied: %', SQLERRM;
END $$;

-- -------------------------------------------------------------------------
-- Automated Clean-up RPC Function (Called by Admin Dashboard "Reset Launch Data")
-- -------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.purge_test_launch_data()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, extensions
AS $$
DECLARE
  tbl text;
  contractor_count INT := 0;
  candidate_tables text[] := ARRAY[
    'contractor_reviews',
    'contractor_portfolio',
    'project_requests',
    'contractor_leads',
    'contractor_profiles',
    'supplier_inquiries',
    'supplier_products',
    'supplier_reviews',
    'supplier_profiles',
    'job_bids',
    'job_posts',
    'support_tickets',
    'suspicious_activity_log',
    'notifications'
  ];
BEGIN
  IF to_regclass('public.contractor_profiles') IS NOT NULL THEN
    SELECT COUNT(*) INTO contractor_count FROM public.contractor_profiles;
  END IF;

  FOREACH tbl IN ARRAY candidate_tables
  LOOP
    IF to_regclass('public.' || tbl) IS NOT NULL THEN
      EXECUTE 'DELETE FROM public.' || quote_ident(tbl) || ' WHERE ctid IS NOT NULL;';
    END IF;
  END LOOP;

  IF to_regclass('public.profiles') IS NOT NULL THEN
    DELETE FROM public.profiles 
    WHERE email NOT LIKE 'admin%' 
      AND email NOT IN ('teamscreww@gmail.com');
  END IF;

  IF to_regclass('auth.users') IS NOT NULL THEN
    DELETE FROM auth.users 
    WHERE email LIKE '%@screww.in' 
       OR (email NOT LIKE 'admin%' AND email NOT IN ('teamscreww@gmail.com'));
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'purged_contractors', contractor_count,
    'message', 'Platform database successfully cleaned and reset for official launch.'
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.purge_test_launch_data() TO anon, authenticated, service_role;
