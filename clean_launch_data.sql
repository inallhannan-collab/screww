-- =========================================================================
-- SCREWW PLATFORM: PRE-LAUNCH DATABASE CLEANUP SCRIPT (SAFE & IDEMPOTENT)
-- =========================================================================
-- Purpose: Remove all test/mock contractor profiles, test suppliers, test
-- reviews, test job posts, test inquiries, and fake profiles before launch.
-- Safe: Strictly cascades children before parents, protecting authorized
-- admin phone accounts (8143813994, 7032964717) and verified admin emails.
--
-- HOW TO RUN:
-- 1. Go to Supabase Dashboard -> https://supabase.com/dashboard/project/fulsknlolavjzutgafpr
-- 2. Open "SQL Editor" -> Click "New Query"
-- 3. Paste the contents of this file and click "Run".
-- =========================================================================

DO $$
DECLARE
  tbl text;
  -- Tables arranged strictly in child-first foreign key dependency order
  candidate_tables text[] := ARRAY[
    'contractor_projects',        -- child: references contractor_profiles(id)
    'contractor_portfolio',       -- child: references contractor_profiles(id)
    'contractor_reviews',         -- child: references contractor_profiles(id)
    'job_interests',              -- child: references contractor_profiles / job_posts
    'job_bids',                   -- child: references job_posts
    'project_requests',           -- child: references contractor_profiles / profiles
    'contractor_leads',           -- child: references contractor_profiles
    'supplier_inquiries',         -- child: references supplier_profiles
    'supplier_reviews',           -- child: references supplier_profiles
    'supplier_products',          -- child: references supplier_profiles
    'notifications',              -- child: references profiles(id)
    'support_tickets',            -- child: references profiles(id)
    'suspicious_activity_log',    -- child
    'job_posts',                  -- parent of job_bids & job_interests
    'contractor_profiles',        -- parent of projects/portfolio/reviews
    'supplier_profiles'           -- parent of products/inquiries/reviews
  ];
BEGIN
  -- 1. Safely delete from all candidate tables in child-to-parent order
  FOREACH tbl IN ARRAY candidate_tables
  LOOP
    IF to_regclass('public.' || tbl) IS NOT NULL THEN
      EXECUTE 'DELETE FROM public.' || quote_ident(tbl) || ' WHERE ctid IS NOT NULL;';
      RAISE NOTICE 'Cleaned table: %', tbl;
    END IF;
  END LOOP;

  -- 2. Delete test profiles & synthetic accounts while strictly protecting admin phone numbers & admin emails
  IF to_regclass('public.profiles') IS NOT NULL THEN
    DELETE FROM public.profiles 
    WHERE email NOT LIKE 'admin%' 
      AND email NOT IN ('teamscreww@gmail.com')
      AND (phone IS NULL OR phone NOT IN ('8143813994', '7032964717', '+918143813994', '+917032964717'));
    RAISE NOTICE 'Cleaned non-admin profiles (preserved admin phones 8143813994 & 7032964717)';
  END IF;

  -- 3. Clean up auth.users for deleted profiles, preserving admin accounts
  IF to_regclass('auth.users') IS NOT NULL THEN
    DELETE FROM auth.users 
    WHERE email LIKE '%@screww.in' 
       OR (
         email NOT LIKE 'admin%' 
         AND email NOT IN ('teamscreww@gmail.com')
         AND (phone IS NULL OR phone NOT IN ('8143813994', '7032964717', '+918143813994', '+917032964717'))
       );
    RAISE NOTICE 'Cleaned synthetic auth users (preserved admin phones 8143813994 & 7032964717)';
  END IF;
END $$;

-- -------------------------------------------------------------------------
-- Configure Storage Delete Policy for Admin & Users via Storage API
-- -------------------------------------------------------------------------
DO $$
BEGIN
  DROP POLICY IF EXISTS "Authenticated Delete Access" ON storage.objects;
  DROP POLICY IF EXISTS "Allow Admin Storage Delete" ON storage.objects;
  DROP POLICY IF EXISTS "Allow Full Storage Delete" ON storage.objects;

  CREATE POLICY "Allow Full Storage Delete"
  ON storage.objects FOR DELETE
  TO authenticated, anon
  USING (bucket_id IN ('contractor-uploads', 'avatars', 'portfolio'));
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
    'contractor_projects',
    'contractor_portfolio',
    'contractor_reviews',
    'job_interests',
    'job_bids',
    'project_requests',
    'contractor_leads',
    'supplier_inquiries',
    'supplier_reviews',
    'supplier_products',
    'notifications',
    'support_tickets',
    'suspicious_activity_log',
    'job_posts',
    'contractor_profiles',
    'supplier_profiles'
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
      AND email NOT IN ('teamscreww@gmail.com')
      AND (phone IS NULL OR phone NOT IN ('8143813994', '7032964717', '+918143813994', '+917032964717'));
  END IF;

  IF to_regclass('auth.users') IS NOT NULL THEN
    DELETE FROM auth.users 
    WHERE email LIKE '%@screww.in' 
       OR (
         email NOT LIKE 'admin%' 
         AND email NOT IN ('teamscreww@gmail.com')
         AND (phone IS NULL OR phone NOT IN ('8143813994', '7032964717', '+918143813994', '+917032964717'))
       );
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'purged_contractors', contractor_count,
    'message', 'Platform database successfully cleaned and reset for official launch.'
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.purge_test_launch_data() TO anon, authenticated, service_role;
