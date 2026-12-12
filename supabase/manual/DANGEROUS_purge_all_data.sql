-- =========================================================================
-- MANUAL ONLY — DESTRUCTIVE. Wipes all marketplace data and non-admin users.
-- =========================================================================
-- This used to also create public.purge_test_launch_data(), callable by anyone
-- with the public anon key, plus an anonymous storage DELETE policy. Both were
-- removed (see supabase/migrations/20261202100000_p0_emergency_lockdown.sql).
--
-- Never turn this into an RPC. If it ever has to run:
--   1. take a backup (Dashboard → Database → Backups)
--   2. check who is kept: SELECT user_id FROM public.user_roles WHERE role = 'admin';
--   3. paste into the SQL editor of the intended project and run.
-- Storage files must be removed from the Dashboard (Storage) by hand.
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

  -- 2. Delete every profile except admins (admins = user_roles.role = 'admin')
  IF to_regclass('public.profiles') IS NOT NULL THEN
    DELETE FROM public.profiles
    WHERE id NOT IN (SELECT user_id FROM public.user_roles WHERE role = 'admin');
    RAISE NOTICE 'Cleaned non-admin profiles';
  END IF;

  -- 3. Delete every auth user except admins
  IF to_regclass('auth.users') IS NOT NULL THEN
    DELETE FROM auth.users
    WHERE id NOT IN (SELECT user_id FROM public.user_roles WHERE role = 'admin');
    RAISE NOTICE 'Cleaned non-admin auth users';
  END IF;
END $$;
