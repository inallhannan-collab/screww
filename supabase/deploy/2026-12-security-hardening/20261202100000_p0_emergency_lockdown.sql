-- =============================================================================
-- P0 EMERGENCY LOCKDOWN  (Phase 1 of security-hardening)
-- =============================================================================
-- Idempotent. Safe to run on a database that has any subset of the old
-- migrations / root *.sql scripts applied. Does not delete user data.
--
-- What it does
--   1. Drops purge_test_launch_data() (anon could wipe every table + auth.users)
--   2. Drops the 2-arg reset_user_password_by_identifier (anon could reset any password)
--   3. Revokes EXECUTE on the remaining OTP/reset/contractor-save RPCs from
--      PUBLIC, anon, authenticated (Phase 2/3 replace them)
--   4. otp_verifications: RLS on, no client policies, no client grants
--   5. user_roles: nobody can grant themselves 'admin' (policies + signup trigger)
--   6. has_role(): search_path = ''
--   7. delete_user_account(): self or real admin only, schema-robust, search_path = ''
--   8. Removes every "anyone can write" policy found in the repo: profiles,
--      contractor_profiles, contractor_portfolio, notifications, contractor_reviews,
--      job_posts, job_interests, project_requests (owner-only writes from now on)
--   9. Privileged columns (is_verified, trust_score, approval_status, is_blocked …)
--      can only be changed by admins / server code
--  10. Storage: no anonymous upload/update/delete; users may only modify objects they own
--
-- Read access is intentionally left as it is today (world-readable profiles etc.);
-- Phase 3 (20261202300000_*) closes the PII reads.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1 + 2. Drop the catastrophic functions (every overload)
-- -----------------------------------------------------------------------------
DO $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT p.oid::regprocedure AS sig
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND (
        p.proname = 'purge_test_launch_data'
        OR (p.proname = 'reset_user_password_by_identifier' AND p.pronargs = 2)
      )
  LOOP
    EXECUTE format('DROP FUNCTION IF EXISTS %s CASCADE', r.sig);
  END LOOP;
END $$;

-- -----------------------------------------------------------------------------
-- 3. Revoke the remaining dangerous RPCs from every client role (every overload)
-- -----------------------------------------------------------------------------
DO $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT p.oid::regprocedure AS sig
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname IN (
        'reset_user_password_by_identifier',
        'record_otp_verification',
        'verify_otp_code',
        'save_contractor_profile_direct'
      )
  LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', r.sig);
  END LOOP;
END $$;

-- -----------------------------------------------------------------------------
-- Helper used by this and later migrations: drop every RLS policy on a table.
-- Not callable by clients.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public._drop_all_policies(_schema text, _table text)
RETURNS void
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE r record;
BEGIN
  FOR r IN SELECT policyname FROM pg_catalog.pg_policies WHERE schemaname = _schema AND tablename = _table
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON %I.%I', r.policyname, _schema, _table);
  END LOOP;
END;
$$;
REVOKE ALL ON FUNCTION public._drop_all_policies(text, text) FROM PUBLIC, anon, authenticated;

-- -----------------------------------------------------------------------------
-- 4. otp_verifications: server-only
-- -----------------------------------------------------------------------------
DO $$
BEGIN
  IF to_regclass('public.otp_verifications') IS NOT NULL THEN
    ALTER TABLE public.otp_verifications ENABLE ROW LEVEL SECURITY;
    PERFORM public._drop_all_policies('public', 'otp_verifications');
    REVOKE ALL ON TABLE public.otp_verifications FROM PUBLIC, anon, authenticated;
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- 6. has_role(): pin search_path (keeps signature; used by many policies)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role
  )
$$;
REVOKE ALL ON FUNCTION public.has_role(uuid, public.app_role) FROM PUBLIC;
-- Policies evaluate has_role() as the calling role, so both client roles need EXECUTE.
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO anon, authenticated, service_role;

-- Convenience for the frontend: "am I an admin?" (uses auth.uid(), takes no arguments)
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT COALESCE(public.has_role(auth.uid(), 'admin'::public.app_role), false)
$$;
REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;

-- -----------------------------------------------------------------------------
-- 5. user_roles: nobody can make themselves admin
-- -----------------------------------------------------------------------------
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
SELECT public._drop_all_policies('public', 'user_roles');

CREATE POLICY "user_roles: read own or admin"
  ON public.user_roles FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));

CREATE POLICY "user_roles: insert own non-admin role"
  ON public.user_roles FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid() AND role::text <> 'admin');

CREATE POLICY "user_roles: update own non-admin role"
  ON public.user_roles FOR UPDATE TO authenticated
  USING (user_id = auth.uid() AND role::text <> 'admin')
  WITH CHECK (user_id = auth.uid() AND role::text <> 'admin');

CREATE POLICY "user_roles: admins manage all"
  ON public.user_roles FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

REVOKE ALL ON TABLE public.user_roles FROM anon;

-- Signup trigger: the role in user metadata is client-controlled, so whitelist it.
-- (Every previous version cast raw_user_meta_data->>'role' straight to app_role,
--  so signUp({ data: { role: 'admin' } }) produced an admin.)
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  meta jsonb := COALESCE(NEW.raw_user_meta_data, '{}'::jsonb);
  requested text := lower(COALESCE(meta->>'role', ''));
  target_role text;
  v_category public.contractor_category;
  v_years integer := 0;
BEGIN
  target_role := CASE WHEN requested IN ('contractor', 'supplier') THEN requested ELSE 'homeowner' END;

  INSERT INTO public.profiles (id, email, full_name, phone)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(meta->>'full_name', ''),
    COALESCE(meta->>'phone', '')
  )
  ON CONFLICT (id) DO UPDATE SET
    email = EXCLUDED.email,
    full_name = CASE WHEN EXCLUDED.full_name <> '' THEN EXCLUDED.full_name ELSE public.profiles.full_name END,
    phone = CASE WHEN EXCLUDED.phone <> '' THEN EXCLUDED.phone ELSE public.profiles.phone END;

  BEGIN
    INSERT INTO public.user_roles (user_id, role)
    VALUES (NEW.id, target_role::public.app_role)
    ON CONFLICT (user_id, role) DO NOTHING;
  EXCEPTION WHEN invalid_text_representation THEN
    -- enum value missing on this database (e.g. no 'supplier'): fall back to homeowner
    target_role := 'homeowner';
    INSERT INTO public.user_roles (user_id, role)
    VALUES (NEW.id, 'homeowner'::public.app_role)
    ON CONFLICT (user_id, role) DO NOTHING;
  END;

  IF target_role = 'contractor' THEN
    BEGIN
      v_category := COALESCE(NULLIF(meta->>'category', ''), 'general')::public.contractor_category;
    EXCEPTION WHEN invalid_text_representation THEN
      v_category := 'general';
    END;
    BEGIN
      v_years := COALESCE(NULLIF(meta->>'years_experience', '')::integer, 0);
    EXCEPTION WHEN invalid_text_representation THEN
      v_years := 0;
    END;

    INSERT INTO public.contractor_profiles (user_id, business_name, category, years_experience, onboarding_completed)
    VALUES (
      NEW.id,
      COALESCE(NULLIF(meta->>'business_name', ''), NULLIF(meta->>'full_name', ''), ''),
      v_category,
      v_years,
      false
    )
    ON CONFLICT (user_id) DO NOTHING;
  END IF;

  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- -----------------------------------------------------------------------------
-- 7. delete_user_account: self or admin only; tolerant of schema drift
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.delete_user_account(target_user_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  caller uuid := auth.uid();
  pair text[];
  -- {table, column}: rows whose column holds the auth user id
  user_pairs text[][] := ARRAY[
    ARRAY['notifications', 'user_id'],
    ARRAY['support_tickets', 'user_id'],
    ARRAY['job_interests', 'contractor_id'],
    ARRAY['project_requests', 'homeowner_id'],
    ARRAY['contractor_reviews', 'homeowner_id'],
    ARRAY['supplier_reviews', 'homeowner_id'],
    ARRAY['supplier_requests', 'customer_id'],
    ARRAY['job_posts', 'homeowner_id'],
    ARRAY['job_posts', 'user_id'],
    ARRAY['profile_views', 'viewer_id']
  ];
  -- {table, column}: rows whose column holds a contractor_profiles.id of this user
  contractor_pairs text[][] := ARRAY[
    ARRAY['contractor_portfolio', 'contractor_id'],
    ARRAY['contractor_project_experiences', 'contractor_id'],
    ARRAY['contractor_reviews', 'contractor_id'],
    ARRAY['project_requests', 'contractor_id'],
    ARRAY['trust_score_components', 'contractor_id']
  ];
  supplier_pairs text[][] := ARRAY[
    ARRAY['supplier_materials', 'supplier_id'],
    ARRAY['supplier_products', 'supplier_id'],
    ARRAY['supplier_reviews', 'supplier_id'],
    ARRAY['supplier_requests', 'supplier_id']
  ];
BEGIN
  IF caller IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;
  IF target_user_id IS NULL
     OR (target_user_id <> caller AND NOT public.has_role(caller, 'admin')) THEN
    RAISE EXCEPTION 'You can only delete your own account' USING ERRCODE = '42501';
  END IF;

  FOREACH pair SLICE 1 IN ARRAY contractor_pairs LOOP
    IF EXISTS (SELECT 1 FROM information_schema.columns
               WHERE table_schema = 'public' AND table_name = pair[1] AND column_name = pair[2]) THEN
      EXECUTE format(
        'DELETE FROM public.%I WHERE %I IN (SELECT id FROM public.contractor_profiles WHERE user_id = $1)',
        pair[1], pair[2]) USING target_user_id;
    END IF;
  END LOOP;

  IF to_regclass('public.supplier_profiles') IS NOT NULL THEN
    FOREACH pair SLICE 1 IN ARRAY supplier_pairs LOOP
      IF EXISTS (SELECT 1 FROM information_schema.columns
                 WHERE table_schema = 'public' AND table_name = pair[1] AND column_name = pair[2]) THEN
        EXECUTE format(
          'DELETE FROM public.%I WHERE %I IN (SELECT id FROM public.supplier_profiles WHERE user_id = $1)',
          pair[1], pair[2]) USING target_user_id;
      END IF;
    END LOOP;
  END IF;

  FOREACH pair SLICE 1 IN ARRAY user_pairs LOOP
    IF EXISTS (SELECT 1 FROM information_schema.columns
               WHERE table_schema = 'public' AND table_name = pair[1] AND column_name = pair[2]) THEN
      EXECUTE format('DELETE FROM public.%I WHERE %I = $1', pair[1], pair[2]) USING target_user_id;
    END IF;
  END LOOP;

  DELETE FROM public.contractor_profiles WHERE user_id = target_user_id;
  IF to_regclass('public.supplier_profiles') IS NOT NULL THEN
    EXECUTE 'DELETE FROM public.supplier_profiles WHERE user_id = $1' USING target_user_id;
  END IF;
  DELETE FROM public.user_roles WHERE user_id = target_user_id;
  DELETE FROM public.profiles WHERE id = target_user_id;
  DELETE FROM auth.users WHERE id = target_user_id;

  RETURN jsonb_build_object('success', true, 'message', 'Account and personal data deleted.');
END;
$$;
REVOKE ALL ON FUNCTION public.delete_user_account(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.delete_user_account(uuid) TO authenticated;

-- -----------------------------------------------------------------------------
-- 9. Privileged-column guard (used by profiles + contractor_profiles)
--    Clients (anon/authenticated) that are not admins cannot change these columns.
--    Server code (service_role, SECURITY DEFINER functions, migrations) is unaffected.
-- -----------------------------------------------------------------------------
-- SECURITY INVOKER on purpose: current_user must be the *calling* role.
-- PostgREST clients run as anon/authenticated; service_role, SECURITY DEFINER
-- functions (owner postgres) and migrations run as other roles and are trusted.
CREATE OR REPLACE FUNCTION public.guard_privileged_columns()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  col text;
  -- columns are passed as trigger arguments
  new_j jsonb := to_jsonb(NEW);
  old_j jsonb;
BEGIN
  IF current_user NOT IN ('anon', 'authenticated') THEN
    RETURN NEW;
  END IF;
  IF public.has_role(auth.uid(), 'admin') THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    old_j := to_jsonb(OLD);
    FOREACH col IN ARRAY TG_ARGV LOOP
      IF new_j ? col AND (new_j -> col) IS DISTINCT FROM (old_j -> col) THEN
        RAISE EXCEPTION 'Column % can only be changed by an administrator', col USING ERRCODE = '42501';
      END IF;
    END LOOP;
  ELSIF TG_OP = 'INSERT' THEN
    -- On insert, privileged columns must be left at their defaults (NULL/false/0) …
    FOREACH col IN ARRAY TG_ARGV LOOP
      IF col = 'approval_status' THEN
        -- … except approval_status, which signup currently sets to 'approved'/'pending'
        IF new_j ? col AND (new_j ->> col) IS NOT NULL AND (new_j ->> col) NOT IN ('pending', 'approved') THEN
          RAISE EXCEPTION 'Column % can only be set by an administrator', col USING ERRCODE = '42501';
        END IF;
      ELSIF new_j ? col
            AND (new_j -> col) IS NOT NULL
            AND (new_j -> col) NOT IN ('false'::jsonb, '0'::jsonb, '1'::jsonb, 'null'::jsonb) THEN
        RAISE EXCEPTION 'Column % can only be set by an administrator', col USING ERRCODE = '42501';
      END IF;
    END LOOP;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.guard_privileged_columns() FROM PUBLIC, anon, authenticated;

-- -----------------------------------------------------------------------------
-- 8. Owner-only writes on every table that had "anyone can write" policies.
--    SELECT policies keep today's visibility (Phase 3 restricts reads).
-- -----------------------------------------------------------------------------

-- profiles ---------------------------------------------------------------------
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
SELECT public._drop_all_policies('public', 'profiles');
CREATE POLICY "profiles: read (temporary, restricted in phase 3)"
  ON public.profiles FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "profiles: insert own"
  ON public.profiles FOR INSERT TO authenticated WITH CHECK (id = auth.uid());
CREATE POLICY "profiles: update own"
  ON public.profiles FOR UPDATE TO authenticated
  USING (id = auth.uid()) WITH CHECK (id = auth.uid());
CREATE POLICY "profiles: admins manage all"
  ON public.profiles FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLE public.profiles FROM anon;

DROP TRIGGER IF EXISTS guard_profiles_privileged ON public.profiles;
CREATE TRIGGER guard_profiles_privileged
  BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.guard_privileged_columns('is_blocked', 'is_suspicious');

-- contractor_profiles ------------------------------------------------------------
ALTER TABLE public.contractor_profiles ENABLE ROW LEVEL SECURITY;
SELECT public._drop_all_policies('public', 'contractor_profiles');
CREATE POLICY "contractor_profiles: read (temporary, restricted in phase 3)"
  ON public.contractor_profiles FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "contractor_profiles: insert own"
  ON public.contractor_profiles FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY "contractor_profiles: update own"
  ON public.contractor_profiles FOR UPDATE TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY "contractor_profiles: admins manage all"
  ON public.contractor_profiles FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLE public.contractor_profiles FROM anon;

DROP TRIGGER IF EXISTS guard_contractor_profiles_privileged ON public.contractor_profiles;
CREATE TRIGGER guard_contractor_profiles_privileged
  BEFORE INSERT OR UPDATE ON public.contractor_profiles
  FOR EACH ROW EXECUTE FUNCTION public.guard_privileged_columns(
    'is_verified', 'trust_score', 'verification_level', 'approval_status');

-- contractor_portfolio -----------------------------------------------------------
DO $$
BEGIN
  IF to_regclass('public.contractor_portfolio') IS NOT NULL THEN
    ALTER TABLE public.contractor_portfolio ENABLE ROW LEVEL SECURITY;
    PERFORM public._drop_all_policies('public', 'contractor_portfolio');
    CREATE POLICY "contractor_portfolio: public read"
      ON public.contractor_portfolio FOR SELECT TO anon, authenticated USING (true);
    CREATE POLICY "contractor_portfolio: owner manages"
      ON public.contractor_portfolio FOR ALL TO authenticated
      USING (contractor_id IN (SELECT id FROM public.contractor_profiles WHERE user_id = auth.uid()))
      WITH CHECK (contractor_id IN (SELECT id FROM public.contractor_profiles WHERE user_id = auth.uid()));
    CREATE POLICY "contractor_portfolio: admins manage all"
      ON public.contractor_portfolio FOR ALL TO authenticated
      USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
    REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLE public.contractor_portfolio FROM anon;
  END IF;
END $$;

-- notifications -------------------------------------------------------------------
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
SELECT public._drop_all_policies('public', 'notifications');
CREATE POLICY "notifications: read own"
  ON public.notifications FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY "notifications: update own"
  ON public.notifications FOR UPDATE TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY "notifications: delete own"
  ON public.notifications FOR DELETE TO authenticated
  USING (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));
-- Temporary: any signed-in user can still create a notification for someone
-- (phase 3 replaces this with create_notification()).
CREATE POLICY "notifications: insert (temporary, signed-in only)"
  ON public.notifications FOR INSERT TO authenticated
  WITH CHECK (auth.uid() IS NOT NULL);
REVOKE ALL ON TABLE public.notifications FROM anon;

-- contractor_reviews --------------------------------------------------------------
ALTER TABLE public.contractor_reviews ENABLE ROW LEVEL SECURITY;
SELECT public._drop_all_policies('public', 'contractor_reviews');
CREATE POLICY "contractor_reviews: public read"
  ON public.contractor_reviews FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "contractor_reviews: insert own"
  ON public.contractor_reviews FOR INSERT TO authenticated
  WITH CHECK (
    homeowner_id = auth.uid()
    AND contractor_id NOT IN (SELECT id FROM public.contractor_profiles WHERE user_id = auth.uid())
  );
CREATE POLICY "contractor_reviews: update own"
  ON public.contractor_reviews FOR UPDATE TO authenticated
  USING (homeowner_id = auth.uid()) WITH CHECK (homeowner_id = auth.uid());
CREATE POLICY "contractor_reviews: delete own"
  ON public.contractor_reviews FOR DELETE TO authenticated
  USING (homeowner_id = auth.uid());
CREATE POLICY "contractor_reviews: admins manage all"
  ON public.contractor_reviews FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLE public.contractor_reviews FROM anon;

-- job_posts -------------------------------------------------------------------------
ALTER TABLE public.job_posts ADD COLUMN IF NOT EXISTS user_id uuid;
ALTER TABLE public.job_posts ENABLE ROW LEVEL SECURITY;
SELECT public._drop_all_policies('public', 'job_posts');
CREATE POLICY "job_posts: read (temporary, contact fields hidden in phase 3)"
  ON public.job_posts FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "job_posts: insert own"
  ON public.job_posts FOR INSERT TO authenticated
  WITH CHECK (homeowner_id = auth.uid() AND (user_id IS NULL OR user_id = auth.uid()));
CREATE POLICY "job_posts: update own"
  ON public.job_posts FOR UPDATE TO authenticated
  USING (homeowner_id = auth.uid() OR user_id = auth.uid())
  WITH CHECK (homeowner_id = auth.uid() OR user_id = auth.uid());
CREATE POLICY "job_posts: delete own"
  ON public.job_posts FOR DELETE TO authenticated
  USING (homeowner_id = auth.uid() OR user_id = auth.uid());
CREATE POLICY "job_posts: admins manage all"
  ON public.job_posts FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLE public.job_posts FROM anon;

-- job_interests ---------------------------------------------------------------------
ALTER TABLE public.job_interests ENABLE ROW LEVEL SECURITY;
SELECT public._drop_all_policies('public', 'job_interests');
CREATE POLICY "job_interests: contractor reads own"
  ON public.job_interests FOR SELECT TO authenticated
  USING (contractor_id = auth.uid());
CREATE POLICY "job_interests: job owner reads interests on own jobs"
  ON public.job_interests FOR SELECT TO authenticated
  USING (job_id IN (SELECT id FROM public.job_posts WHERE homeowner_id = auth.uid() OR user_id = auth.uid()));
CREATE POLICY "job_interests: contractor expresses interest"
  ON public.job_interests FOR INSERT TO authenticated
  WITH CHECK (contractor_id = auth.uid());
CREATE POLICY "job_interests: contractor withdraws"
  ON public.job_interests FOR DELETE TO authenticated
  USING (contractor_id = auth.uid());
CREATE POLICY "job_interests: admins manage all"
  ON public.job_interests FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
REVOKE ALL ON TABLE public.job_interests FROM anon;

-- update_job_interested_count(): pin search_path
CREATE OR REPLACE FUNCTION public.update_job_interested_count()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE public.job_posts SET interested_count = COALESCE(interested_count, 0) + 1 WHERE id = NEW.job_id;
  ELSIF TG_OP = 'DELETE' THEN
    UPDATE public.job_posts SET interested_count = GREATEST(0, COALESCE(interested_count, 0) - 1) WHERE id = OLD.job_id;
  END IF;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.update_job_interested_count() FROM PUBLIC, anon, authenticated;

-- project_requests ------------------------------------------------------------------
ALTER TABLE public.project_requests ENABLE ROW LEVEL SECURITY;
SELECT public._drop_all_policies('public', 'project_requests');
CREATE POLICY "project_requests: parties read"
  ON public.project_requests FOR SELECT TO authenticated
  USING (
    homeowner_id = auth.uid()
    OR contractor_id IN (SELECT id FROM public.contractor_profiles WHERE user_id = auth.uid())
    OR public.has_role(auth.uid(), 'admin')
  );
CREATE POLICY "project_requests: homeowner creates"
  ON public.project_requests FOR INSERT TO authenticated
  WITH CHECK (homeowner_id = auth.uid());
CREATE POLICY "project_requests: parties update"
  ON public.project_requests FOR UPDATE TO authenticated
  USING (
    homeowner_id = auth.uid()
    OR contractor_id IN (SELECT id FROM public.contractor_profiles WHERE user_id = auth.uid())
  )
  WITH CHECK (
    homeowner_id = auth.uid()
    OR contractor_id IN (SELECT id FROM public.contractor_profiles WHERE user_id = auth.uid())
  );
CREATE POLICY "project_requests: homeowner deletes"
  ON public.project_requests FOR DELETE TO authenticated
  USING (homeowner_id = auth.uid());
CREATE POLICY "project_requests: admins manage all"
  ON public.project_requests FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
REVOKE ALL ON TABLE public.project_requests FROM anon;

-- -----------------------------------------------------------------------------
-- 10. Storage: no anonymous writes; only the uploader may update/delete an object
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "Allow Full Storage Delete"     ON storage.objects;
DROP POLICY IF EXISTS "Allow Admin Storage Delete"    ON storage.objects;
DROP POLICY IF EXISTS "Universal Upload Access"       ON storage.objects;
DROP POLICY IF EXISTS "Universal Update Access"       ON storage.objects;
DROP POLICY IF EXISTS "Authenticated Upload Access"   ON storage.objects;
DROP POLICY IF EXISTS "Authenticated Update Access"   ON storage.objects;
DROP POLICY IF EXISTS "Authenticated Delete Access"   ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can upload" ON storage.objects;
DROP POLICY IF EXISTS "Users can delete own uploads"  ON storage.objects;

DROP POLICY IF EXISTS "contractor-uploads: signed-in upload" ON storage.objects;
CREATE POLICY "contractor-uploads: signed-in upload"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'contractor-uploads');

DROP POLICY IF EXISTS "contractor-uploads: owner update" ON storage.objects;
CREATE POLICY "contractor-uploads: owner update"
  ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'contractor-uploads' AND owner_id = auth.uid()::text)
  WITH CHECK (bucket_id = 'contractor-uploads' AND owner_id = auth.uid()::text);

DROP POLICY IF EXISTS "contractor-uploads: owner delete" ON storage.objects;
CREATE POLICY "contractor-uploads: owner delete"
  ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'contractor-uploads' AND owner_id = auth.uid()::text);
