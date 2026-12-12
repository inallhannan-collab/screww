-- =============================================================================
-- PHASE 3 — data exposure & RLS
-- =============================================================================
--  profiles              owner/admin only; others read public_profiles (no email/phone)
--  contractor_profiles   KYC columns moved to contractor_kyc (owner/admin only);
--                        phone numbers can no longer live in public reference_contacts
--  job_posts             homeowner_phone not selectable; get_job_contact() for the
--                        owner, admins, and contractors who expressed interest
--  contractor_project_experiences  client_phone not selectable; owner via RPC
--  supplier_profiles     verification_docs_url not selectable by clients
--  save_contractor_profile_direct  uses auth.uid(), no auth.users writes
--  notifications         created only via create_notification() (relationship-checked)
--  every remaining always-true policy fixed or justified (docs/security/03-rls.md)
-- Idempotent. Depends on 20261202100000 (_drop_all_policies, guard_privileged_columns).
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. profiles
-- -----------------------------------------------------------------------------
SELECT public._drop_all_policies('public', 'profiles');
CREATE POLICY "profiles: read own"
  ON public.profiles FOR SELECT TO authenticated USING (id = auth.uid());
CREATE POLICY "profiles: insert own"
  ON public.profiles FOR INSERT TO authenticated WITH CHECK (id = auth.uid());
CREATE POLICY "profiles: update own"
  ON public.profiles FOR UPDATE TO authenticated USING (id = auth.uid()) WITH CHECK (id = auth.uid());
CREATE POLICY "profiles: admins manage all"
  ON public.profiles FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
REVOKE ALL ON TABLE public.profiles FROM anon;

-- Display-safe projection of every profile. Runs as the view owner (bypasses RLS on
-- purpose) and therefore exposes ONLY these columns.
DROP VIEW IF EXISTS public.public_profiles;
CREATE VIEW public.public_profiles WITH (security_invoker = false) AS
  SELECT p.id, p.full_name, p.avatar_url, p.created_at
  FROM public.profiles p;
REVOKE ALL ON public.public_profiles FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.public_profiles TO anon, authenticated;
COMMENT ON VIEW public.public_profiles IS 'Public, display-safe profile fields (no email/phone). Use for other users.';

-- -----------------------------------------------------------------------------
-- 2. contractor_kyc + contractor_profiles
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.contractor_kyc (
  user_id                    uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  aadhar_number              text,
  govt_id_url                text,    -- storage path (kyc-docs bucket) or legacy public URL
  business_registration_url  text,
  reference_details          text,
  contact_phone              text,
  additional_phones          text[] NOT NULL DEFAULT '{}',
  extra                      jsonb NOT NULL DEFAULT '{}'::jsonb,  -- other private keys moved out of reference_contacts
  updated_at                 timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.contractor_kyc ENABLE ROW LEVEL SECURITY;
SELECT public._drop_all_policies('public', 'contractor_kyc');
CREATE POLICY "contractor_kyc: owner reads"   ON public.contractor_kyc FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY "contractor_kyc: owner inserts" ON public.contractor_kyc FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY "contractor_kyc: owner updates" ON public.contractor_kyc FOR UPDATE TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY "contractor_kyc: admins manage all" ON public.contractor_kyc FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
REVOKE ALL ON TABLE public.contractor_kyc FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE ON TABLE public.contractor_kyc TO authenticated;
GRANT ALL ON TABLE public.contractor_kyc TO service_role;

-- Move existing KYC data (only if the legacy columns still exist), then drop the columns.
DO $$
DECLARE has_cols boolean;
BEGIN
  SELECT count(*) = 4 INTO has_cols FROM information_schema.columns
  WHERE table_schema = 'public' AND table_name = 'contractor_profiles'
    AND column_name IN ('aadhar_number', 'govt_id_url', 'business_registration_url', 'reference_details');
  IF has_cols THEN
    EXECUTE $q$
      INSERT INTO public.contractor_kyc (user_id, aadhar_number, govt_id_url, business_registration_url, reference_details)
      SELECT cp.user_id, NULLIF(cp.aadhar_number, ''), NULLIF(cp.govt_id_url, ''),
             NULLIF(cp.business_registration_url, ''), NULLIF(cp.reference_details, '')
      FROM public.contractor_profiles cp
      JOIN auth.users u ON u.id = cp.user_id
      ON CONFLICT (user_id) DO UPDATE SET
        aadhar_number             = COALESCE(EXCLUDED.aadhar_number, public.contractor_kyc.aadhar_number),
        govt_id_url               = COALESCE(EXCLUDED.govt_id_url, public.contractor_kyc.govt_id_url),
        business_registration_url = COALESCE(EXCLUDED.business_registration_url, public.contractor_kyc.business_registration_url),
        reference_details         = COALESCE(EXCLUDED.reference_details, public.contractor_kyc.reference_details)
    $q$;
  END IF;
END $$;
ALTER TABLE public.contractor_profiles DROP COLUMN IF EXISTS aadhar_number;
ALTER TABLE public.contractor_profiles DROP COLUMN IF EXISTS govt_id_url;
ALTER TABLE public.contractor_profiles DROP COLUMN IF EXISTS business_registration_url;
ALTER TABLE public.contractor_profiles DROP COLUMN IF EXISTS reference_details;

-- reference_contacts is a public JSON blob (feed posts, pricing, display names). Any
-- private keys written into it are moved to contractor_kyc on the way in.
CREATE OR REPLACE FUNCTION public.contractor_profiles_extract_private()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  rc jsonb := NEW.reference_contacts;
  private_keys text[] := ARRAY['phone', 'additional_phones', 'email', 'aadhar_number', 'aadhaar', 'govt_id_url',
                               'business_registration_url', 'reference_details', 'references'];
  moved jsonb := '{}'::jsonb;
  k text;
  phones text[];
BEGIN
  IF rc IS NULL OR jsonb_typeof(rc) <> 'object' THEN
    RETURN NEW;
  END IF;
  FOREACH k IN ARRAY private_keys LOOP
    IF rc ? k THEN
      moved := moved || jsonb_build_object(k, rc -> k);
      rc := rc - k;
    END IF;
  END LOOP;
  IF moved = '{}'::jsonb THEN
    RETURN NEW;
  END IF;

  IF jsonb_typeof(moved -> 'additional_phones') = 'array' THEN
    SELECT COALESCE(array_agg(DISTINCT x), '{}') INTO phones
    FROM jsonb_array_elements_text(moved -> 'additional_phones') AS t(x)
    WHERE x ~ '^[6-9][0-9]{9}$';
  END IF;

  INSERT INTO public.contractor_kyc AS k (user_id, contact_phone, additional_phones, extra)
  VALUES (
    NEW.user_id,
    NULLIF(moved ->> 'phone', ''),
    COALESCE(phones, '{}'),
    moved - 'phone' - 'additional_phones'
  )
  ON CONFLICT (user_id) DO UPDATE SET
    contact_phone     = COALESCE(NULLIF(moved ->> 'phone', ''), k.contact_phone),
    additional_phones = CASE WHEN moved ? 'additional_phones' THEN COALESCE(phones, '{}') ELSE k.additional_phones END,
    extra             = k.extra || (moved - 'phone' - 'additional_phones'),
    updated_at        = now();

  NEW.reference_contacts := rc;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.contractor_profiles_extract_private() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS contractor_profiles_extract_private ON public.contractor_profiles;
CREATE TRIGGER contractor_profiles_extract_private
  BEFORE INSERT OR UPDATE OF reference_contacts ON public.contractor_profiles
  FOR EACH ROW EXECUTE FUNCTION public.contractor_profiles_extract_private();

-- Clean existing rows (fires the trigger).
UPDATE public.contractor_profiles
SET reference_contacts = reference_contacts
WHERE jsonb_typeof(reference_contacts) = 'object'
  AND reference_contacts ?| ARRAY['phone', 'additional_phones', 'email', 'aadhar_number', 'aadhaar', 'govt_id_url',
                                  'business_registration_url', 'reference_details', 'references'];

-- contractor_profiles now holds display data only -> public read is intended.
SELECT public._drop_all_policies('public', 'contractor_profiles');
CREATE POLICY "contractor_profiles: public read (display data only)"
  ON public.contractor_profiles FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "contractor_profiles: insert own"
  ON public.contractor_profiles FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY "contractor_profiles: update own"
  ON public.contractor_profiles FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY "contractor_profiles: admins manage all"
  ON public.contractor_profiles FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- The phone lookup used by the auth functions now reads contractor_kyc.
CREATE OR REPLACE FUNCTION public.auth_find_accounts_by_phone(_phone text)
RETURNS TABLE (user_id uuid, email text, match text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  WITH hits AS (
    SELECT u.id AS user_id, 1 AS rank, 'synthetic_email' AS match
    FROM auth.users u
    WHERE lower(u.email) = _phone || '@screww.in'
    UNION ALL
    SELECT p.id, 2, 'profile_phone'
    FROM public.verified_phones v
    JOIN public.profiles p ON p.id = v.user_id
    WHERE v.phone = _phone AND v.kind = 'primary'
      AND right(regexp_replace(COALESCE(p.phone, ''), '\D', '', 'g'), 10) = _phone
    UNION ALL
    SELECT k.user_id, 3, 'additional_phone'
    FROM public.verified_phones v
    JOIN public.contractor_kyc k ON k.user_id = v.user_id
    WHERE v.phone = _phone AND v.kind = 'additional' AND _phone = ANY (k.additional_phones)
  ),
  best AS (
    SELECT DISTINCT ON (h.user_id) h.user_id, h.rank, h.match
    FROM hits h
    ORDER BY h.user_id, h.rank
  )
  SELECT b.user_id, u.email::text, b.match
  FROM best b
  JOIN auth.users u ON u.id = b.user_id
  ORDER BY b.rank, u.created_at
  LIMIT 5
$$;
REVOKE ALL ON FUNCTION public.auth_find_accounts_by_phone(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.auth_find_accounts_by_phone(text) TO service_role;

-- Business contact number of an approved contractor, for signed-in users only.
CREATE OR REPLACE FUNCTION public.get_contractor_contact(_contractor_id uuid)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT COALESCE(NULLIF(k.contact_phone, ''), NULLIF(p.phone, ''))
  FROM public.contractor_profiles cp
  LEFT JOIN public.contractor_kyc k ON k.user_id = cp.user_id
  LEFT JOIN public.profiles p ON p.id = cp.user_id
  WHERE (cp.id = _contractor_id OR cp.user_id = _contractor_id)
    AND auth.uid() IS NOT NULL
    AND COALESCE(cp.approval_status, 'approved') NOT IN ('blocked', 'rejected')
  LIMIT 1
$$;
REVOKE ALL ON FUNCTION public.get_contractor_contact(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_contractor_contact(uuid) TO authenticated;

-- -----------------------------------------------------------------------------
-- 3. job_posts: homeowner_phone is not selectable through the API
-- -----------------------------------------------------------------------------
DO $$
DECLARE cols text;
BEGIN
  SELECT string_agg(quote_ident(column_name), ', ' ORDER BY ordinal_position) INTO cols
  FROM information_schema.columns
  WHERE table_schema = 'public' AND table_name = 'job_posts' AND column_name <> 'homeowner_phone';
  EXECUTE 'REVOKE SELECT ON TABLE public.job_posts FROM PUBLIC, anon, authenticated';
  EXECUTE format('GRANT SELECT (%s) ON TABLE public.job_posts TO anon, authenticated', cols);
END $$;

SELECT public._drop_all_policies('public', 'job_posts');
CREATE POLICY "job_posts: public read (contact phone is column-protected)"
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

-- Contact phone of a job: owner, admins, and contractors who expressed interest
-- (the homeowner opted in by entering a phone on the post).
CREATE OR REPLACE FUNCTION public.get_job_contact(_job_id uuid)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT NULLIF(j.homeowner_phone, '')
  FROM public.job_posts j
  WHERE j.id = _job_id
    AND auth.uid() IS NOT NULL
    AND (
      j.homeowner_id = auth.uid()
      OR j.user_id = auth.uid()
      OR public.has_role(auth.uid(), 'admin')
      OR EXISTS (SELECT 1 FROM public.job_interests ji WHERE ji.job_id = j.id AND ji.contractor_id = auth.uid())
    )
$$;
REVOKE ALL ON FUNCTION public.get_job_contact(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_job_contact(uuid) TO authenticated;

-- Batch version for job lists: returns only the jobs whose phone the caller may see.
CREATE OR REPLACE FUNCTION public.get_job_contacts(_job_ids uuid[])
RETURNS TABLE (job_id uuid, homeowner_phone text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT j.id, j.homeowner_phone
  FROM public.job_posts j
  WHERE j.id = ANY (_job_ids)
    AND auth.uid() IS NOT NULL
    AND COALESCE(j.homeowner_phone, '') <> ''
    AND (
      j.homeowner_id = auth.uid()
      OR j.user_id = auth.uid()
      OR public.has_role(auth.uid(), 'admin')
      OR EXISTS (SELECT 1 FROM public.job_interests ji WHERE ji.job_id = j.id AND ji.contractor_id = auth.uid())
    )
$$;
REVOKE ALL ON FUNCTION public.get_job_contacts(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_job_contacts(uuid[]) TO authenticated;

-- -----------------------------------------------------------------------------
-- 4. contractor_project_experiences: client_phone is owner-only
-- -----------------------------------------------------------------------------
DO $$
DECLARE cols text;
BEGIN
  IF to_regclass('public.contractor_project_experiences') IS NULL THEN RETURN; END IF;
  SELECT string_agg(quote_ident(column_name), ', ' ORDER BY ordinal_position) INTO cols
  FROM information_schema.columns
  WHERE table_schema = 'public' AND table_name = 'contractor_project_experiences' AND column_name <> 'client_phone';
  EXECUTE 'REVOKE SELECT ON TABLE public.contractor_project_experiences FROM PUBLIC, anon, authenticated';
  EXECUTE format('GRANT SELECT (%s) ON TABLE public.contractor_project_experiences TO anon, authenticated', cols);
  REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLE public.contractor_project_experiences FROM anon;

  PERFORM public._drop_all_policies('public', 'contractor_project_experiences');
  CREATE POLICY "experiences: public read (client phone is column-protected)"
    ON public.contractor_project_experiences FOR SELECT TO anon, authenticated USING (true);
  CREATE POLICY "experiences: owner manages"
    ON public.contractor_project_experiences FOR ALL TO authenticated
    USING (contractor_id = auth.uid() OR contractor_id IN (SELECT id FROM public.contractor_profiles WHERE user_id = auth.uid()))
    WITH CHECK (contractor_id = auth.uid() OR contractor_id IN (SELECT id FROM public.contractor_profiles WHERE user_id = auth.uid()));
  CREATE POLICY "experiences: admins manage all"
    ON public.contractor_project_experiences FOR ALL TO authenticated
    USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
END $$;

CREATE OR REPLACE FUNCTION public.get_my_experience_client_phones()
RETURNS TABLE (id uuid, client_phone text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT e.id, e.client_phone
  FROM public.contractor_project_experiences e
  WHERE auth.uid() IS NOT NULL
    AND (e.contractor_id = auth.uid()
         OR e.contractor_id IN (SELECT id FROM public.contractor_profiles WHERE user_id = auth.uid()))
$$;
REVOKE ALL ON FUNCTION public.get_my_experience_client_phones() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_experience_client_phones() TO authenticated;

-- -----------------------------------------------------------------------------
-- 5. save_contractor_profile_direct: auth.uid(), no p_user_id, no auth.users writes
-- -----------------------------------------------------------------------------
DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT p.oid::regprocedure AS sig FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
           WHERE n.nspname = 'public' AND p.proname = 'save_contractor_profile_direct'
  LOOP
    EXECUTE format('DROP FUNCTION IF EXISTS %s', r.sig);
  END LOOP;
END $$;

CREATE FUNCTION public.save_contractor_profile_direct(
  p_business_name TEXT DEFAULT NULL,
  p_category TEXT DEFAULT NULL,
  p_bio TEXT DEFAULT NULL,
  p_years_experience INTEGER DEFAULT NULL,
  p_pricing_min NUMERIC DEFAULT NULL,
  p_pricing_max NUMERIC DEFAULT NULL,
  p_pricing_unit TEXT DEFAULT NULL,
  p_areas_served TEXT[] DEFAULT NULL,
  p_avatar_url TEXT DEFAULT NULL,
  p_banner_url TEXT DEFAULT NULL,
  p_portfolio_images TEXT[] DEFAULT NULL,
  p_reference_contacts JSONB DEFAULT NULL,
  p_onboarding_completed BOOLEAN DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  uid uuid := auth.uid();
  v_category public.contractor_category;
  v_result jsonb;
BEGIN
  IF uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  BEGIN
    v_category := NULLIF(p_category, '')::public.contractor_category;
  EXCEPTION WHEN invalid_text_representation THEN
    v_category := NULL;
  END;

  INSERT INTO public.contractor_profiles (user_id, business_name, category, onboarding_completed, approval_status)
  VALUES (uid, COALESCE(NULLIF(p_business_name, ''), ''), COALESCE(v_category, 'general'), COALESCE(p_onboarding_completed, false), 'approved')
  ON CONFLICT (user_id) DO NOTHING;

  UPDATE public.contractor_profiles cp SET
    business_name        = COALESCE(NULLIF(p_business_name, ''), cp.business_name),
    category             = COALESCE(v_category, cp.category),
    bio                  = COALESCE(NULLIF(p_bio, ''), cp.bio),
    years_experience     = CASE WHEN p_years_experience > 0 THEN p_years_experience ELSE cp.years_experience END,
    pricing_min          = CASE WHEN p_pricing_min > 0 THEN p_pricing_min ELSE cp.pricing_min END,
    pricing_max          = CASE WHEN p_pricing_max > 0 THEN p_pricing_max ELSE cp.pricing_max END,
    areas_served         = CASE WHEN cardinality(p_areas_served) > 0 THEN p_areas_served ELSE cp.areas_served END,
    banner_url           = COALESCE(NULLIF(p_banner_url, ''), cp.banner_url),
    portfolio_images     = CASE WHEN cardinality(p_portfolio_images) > 0 THEN p_portfolio_images ELSE cp.portfolio_images END,
    reference_contacts   = CASE
                             WHEN p_reference_contacts IS NOT NULL AND jsonb_typeof(p_reference_contacts) = 'object'
                                  AND p_reference_contacts <> '{}'::jsonb
                             THEN (CASE WHEN jsonb_typeof(cp.reference_contacts) = 'object' THEN cp.reference_contacts ELSE '{}'::jsonb END)
                                  || p_reference_contacts
                                  || CASE WHEN p_pricing_unit IS NOT NULL THEN jsonb_build_object('pricing_unit', p_pricing_unit) ELSE '{}'::jsonb END
                             WHEN p_pricing_unit IS NOT NULL
                             THEN (CASE WHEN jsonb_typeof(cp.reference_contacts) = 'object' THEN cp.reference_contacts ELSE '{}'::jsonb END)
                                  || jsonb_build_object('pricing_unit', p_pricing_unit)
                             ELSE cp.reference_contacts
                           END,
    onboarding_completed = COALESCE(p_onboarding_completed, cp.onboarding_completed),
    updated_at           = now()
  WHERE cp.user_id = uid;

  UPDATE public.profiles SET
    full_name  = COALESCE(NULLIF(p_business_name, ''), full_name),
    avatar_url = COALESCE(NULLIF(p_avatar_url, ''), avatar_url),
    updated_at = now()
  WHERE id = uid;

  SELECT to_jsonb(c.*) INTO v_result FROM public.contractor_profiles c WHERE c.user_id = uid;
  RETURN jsonb_build_object('success', true, 'profile', v_result);
END;
$$;
REVOKE ALL ON FUNCTION public.save_contractor_profile_direct(text, text, text, integer, numeric, numeric, text, text[], text, text, text[], jsonb, boolean)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.save_contractor_profile_direct(text, text, text, integer, numeric, numeric, text, text[], text, text, text[], jsonb, boolean)
  TO authenticated;

-- -----------------------------------------------------------------------------
-- 6. notifications: only through create_notification()
-- -----------------------------------------------------------------------------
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
REVOKE ALL ON TABLE public.notifications FROM PUBLIC, anon;
REVOKE INSERT ON TABLE public.notifications FROM authenticated;
GRANT SELECT, UPDATE, DELETE ON TABLE public.notifications TO authenticated;

-- A user may notify:
--   themselves; anyone (admins); a contractor/supplier business account (likes,
--   comments, leads, profile views, follows); or a user they share a job interest,
--   project request or supplier request with (both directions).
-- _target may be an auth user id, a contractor_profiles.id or a supplier_profiles.id.
CREATE OR REPLACE FUNCTION public.create_notification(
  _target uuid,
  _type text,
  _title text,
  _message text,
  _link text DEFAULT '',
  _data jsonb DEFAULT '{}'::jsonb
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  caller uuid := auth.uid();
  target_user uuid;
  allowed boolean := false;
  new_id uuid;
BEGIN
  IF caller IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  SELECT u.id INTO target_user FROM auth.users u WHERE u.id = _target;
  IF target_user IS NULL THEN
    SELECT cp.user_id INTO target_user FROM public.contractor_profiles cp WHERE cp.id = _target;
  END IF;
  IF target_user IS NULL AND to_regclass('public.supplier_profiles') IS NOT NULL THEN
    EXECUTE 'SELECT user_id FROM public.supplier_profiles WHERE id = $1' INTO target_user USING _target;
  END IF;
  IF target_user IS NULL THEN
    RETURN NULL; -- unknown target: silently ignore (clients fan out to several id kinds)
  END IF;

  allowed :=
    target_user = caller
    OR public.has_role(caller, 'admin')
    OR EXISTS (SELECT 1 FROM public.contractor_profiles WHERE user_id = target_user)
    OR (to_regclass('public.supplier_profiles') IS NOT NULL
        AND EXISTS (SELECT 1 FROM public.supplier_profiles WHERE user_id = target_user))
    OR EXISTS (SELECT 1 FROM public.job_interests ji JOIN public.job_posts j ON j.id = ji.job_id
               WHERE (ji.contractor_id = caller AND (j.homeowner_id = target_user OR j.user_id = target_user))
                  OR (ji.contractor_id = target_user AND (j.homeowner_id = caller OR j.user_id = caller)))
    OR EXISTS (SELECT 1 FROM public.project_requests pr JOIN public.contractor_profiles cp ON cp.id = pr.contractor_id
               WHERE (pr.homeowner_id = caller AND cp.user_id = target_user)
                  OR (pr.homeowner_id = target_user AND cp.user_id = caller));

  IF NOT allowed AND to_regclass('public.supplier_requests') IS NOT NULL THEN
    EXECUTE 'SELECT EXISTS (SELECT 1 FROM public.supplier_requests sr JOIN public.supplier_profiles sp ON sp.id = sr.supplier_id
             WHERE (sr.customer_id = $1 AND sp.user_id = $2) OR (sr.customer_id = $2 AND sp.user_id = $1))'
      INTO allowed USING caller, target_user;
  END IF;

  IF NOT allowed THEN
    RAISE EXCEPTION 'Not allowed to notify this user' USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.notifications (user_id, type, title, message, link, data, is_read)
  VALUES (
    target_user,
    left(COALESCE(NULLIF(_type, ''), 'general'), 64),
    left(COALESCE(_title, ''), 200),
    left(COALESCE(_message, ''), 2000),
    left(COALESCE(_link, ''), 500),
    COALESCE(_data, '{}'::jsonb) || jsonb_build_object('sender_id', caller),
    false
  )
  RETURNING id INTO new_id;
  RETURN new_id;
END;
$$;
REVOKE ALL ON FUNCTION public.create_notification(uuid, text, text, text, text, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_notification(uuid, text, text, text, text, jsonb) TO authenticated;

-- -----------------------------------------------------------------------------
-- 7. Remaining always-true policies
-- -----------------------------------------------------------------------------

-- profile_views: anyone may record a view (anonymous visitors count), but only as
-- themselves; only the profile owner (and admins) can read them.
DO $$
BEGIN
  IF to_regclass('public.profile_views') IS NULL THEN RETURN; END IF;
  ALTER TABLE public.profile_views ENABLE ROW LEVEL SECURITY;
  PERFORM public._drop_all_policies('public', 'profile_views');
  CREATE POLICY "profile_views: record a view as yourself"
    ON public.profile_views FOR INSERT TO anon, authenticated
    WITH CHECK (viewer_id IS NULL OR viewer_id = auth.uid());
  CREATE POLICY "profile_views: owner reads"
    ON public.profile_views FOR SELECT TO authenticated
    USING (target_user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));
  REVOKE UPDATE, DELETE, TRUNCATE ON TABLE public.profile_views FROM anon, authenticated;
END $$;

-- support_tickets: owner + admins
DO $$
BEGIN
  IF to_regclass('public.support_tickets') IS NULL THEN RETURN; END IF;
  ALTER TABLE public.support_tickets ENABLE ROW LEVEL SECURITY;
  PERFORM public._drop_all_policies('public', 'support_tickets');
  CREATE POLICY "support_tickets: read own" ON public.support_tickets FOR SELECT TO authenticated USING (user_id = auth.uid());
  CREATE POLICY "support_tickets: create own" ON public.support_tickets FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
  CREATE POLICY "support_tickets: admins manage all" ON public.support_tickets FOR ALL TO authenticated
    USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
  REVOKE ALL ON TABLE public.support_tickets FROM anon;
END $$;

-- supplier_requests: signed-in customers only, as themselves
DO $$
BEGIN
  IF to_regclass('public.supplier_requests') IS NULL THEN RETURN; END IF;
  PERFORM public._drop_all_policies('public', 'supplier_requests');
  CREATE POLICY "supplier_requests: customer creates own" ON public.supplier_requests FOR INSERT TO authenticated
    WITH CHECK (customer_id = auth.uid());
  CREATE POLICY "supplier_requests: customer reads own" ON public.supplier_requests FOR SELECT TO authenticated
    USING (customer_id = auth.uid());
  CREATE POLICY "supplier_requests: supplier reads own" ON public.supplier_requests FOR SELECT TO authenticated
    USING (supplier_id IN (SELECT id FROM public.supplier_profiles WHERE user_id = auth.uid()));
  CREATE POLICY "supplier_requests: supplier updates own" ON public.supplier_requests FOR UPDATE TO authenticated
    USING (supplier_id IN (SELECT id FROM public.supplier_profiles WHERE user_id = auth.uid()))
    WITH CHECK (supplier_id IN (SELECT id FROM public.supplier_profiles WHERE user_id = auth.uid()));
  CREATE POLICY "supplier_requests: admins manage all" ON public.supplier_requests FOR ALL TO authenticated
    USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
  REVOKE ALL ON TABLE public.supplier_requests FROM anon;
END $$;

-- supplier_reviews: public read (reviews are public by design), authors write their own
DO $$
BEGIN
  IF to_regclass('public.supplier_reviews') IS NULL THEN RETURN; END IF;
  PERFORM public._drop_all_policies('public', 'supplier_reviews');
  CREATE POLICY "supplier_reviews: public read" ON public.supplier_reviews FOR SELECT TO anon, authenticated USING (true);
  CREATE POLICY "supplier_reviews: author inserts" ON public.supplier_reviews FOR INSERT TO authenticated WITH CHECK (homeowner_id = auth.uid());
  CREATE POLICY "supplier_reviews: author updates" ON public.supplier_reviews FOR UPDATE TO authenticated
    USING (homeowner_id = auth.uid()) WITH CHECK (homeowner_id = auth.uid());
  CREATE POLICY "supplier_reviews: author deletes" ON public.supplier_reviews FOR DELETE TO authenticated USING (homeowner_id = auth.uid());
  CREATE POLICY "supplier_reviews: admins manage all" ON public.supplier_reviews FOR ALL TO authenticated
    USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
  REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLE public.supplier_reviews FROM anon;
END $$;

-- supplier_profiles: approved profiles are public business listings; the
-- verification document URL is not selectable by clients.
DO $$
DECLARE cols text;
BEGIN
  IF to_regclass('public.supplier_profiles') IS NULL THEN RETURN; END IF;
  SELECT string_agg(quote_ident(column_name), ', ' ORDER BY ordinal_position) INTO cols
  FROM information_schema.columns
  WHERE table_schema = 'public' AND table_name = 'supplier_profiles' AND column_name <> 'verification_docs_url';
  EXECUTE 'REVOKE SELECT ON TABLE public.supplier_profiles FROM PUBLIC, anon, authenticated';
  EXECUTE format('GRANT SELECT (%s) ON TABLE public.supplier_profiles TO anon, authenticated', cols);
  REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLE public.supplier_profiles FROM anon;

  PERFORM public._drop_all_policies('public', 'supplier_profiles');
  CREATE POLICY "supplier_profiles: public read approved" ON public.supplier_profiles FOR SELECT TO anon, authenticated
    USING (approval_status = 'approved' OR user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));
  CREATE POLICY "supplier_profiles: owner inserts" ON public.supplier_profiles FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
  CREATE POLICY "supplier_profiles: owner updates" ON public.supplier_profiles FOR UPDATE TO authenticated
    USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
  CREATE POLICY "supplier_profiles: owner deletes" ON public.supplier_profiles FOR DELETE TO authenticated USING (user_id = auth.uid());
  CREATE POLICY "supplier_profiles: admins manage all" ON public.supplier_profiles FOR ALL TO authenticated
    USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));

  DROP TRIGGER IF EXISTS guard_supplier_profiles_privileged ON public.supplier_profiles;
  CREATE TRIGGER guard_supplier_profiles_privileged
    BEFORE INSERT OR UPDATE ON public.supplier_profiles
    FOR EACH ROW EXECUTE FUNCTION public.guard_privileged_columns('is_verified', 'approval_status');
END $$;

CREATE OR REPLACE FUNCTION public.get_my_supplier_docs_url()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT verification_docs_url FROM public.supplier_profiles WHERE user_id = auth.uid() LIMIT 1
$$;
REVOKE ALL ON FUNCTION public.get_my_supplier_docs_url() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_supplier_docs_url() TO authenticated;

-- trust_score_components: scores are shown on public profiles (justified public read);
-- only admins write.
DO $$
BEGIN
  IF to_regclass('public.trust_score_components') IS NULL THEN RETURN; END IF;
  PERFORM public._drop_all_policies('public', 'trust_score_components');
  CREATE POLICY "trust_scores: public read" ON public.trust_score_components FOR SELECT TO anon, authenticated USING (true);
  CREATE POLICY "trust_scores: admins manage" ON public.trust_score_components FOR ALL TO authenticated
    USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
  REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLE public.trust_score_components FROM anon; -- admin writes gated by RLS
END $$;

-- suspicious_activity_log: normalise
DO $$
BEGIN
  IF to_regclass('public.suspicious_activity_log') IS NULL THEN RETURN; END IF;
  PERFORM public._drop_all_policies('public', 'suspicious_activity_log');
  CREATE POLICY "suspicious_activity: log own" ON public.suspicious_activity_log FOR INSERT TO authenticated
    WITH CHECK (user_id = auth.uid());
  CREATE POLICY "suspicious_activity: admins manage" ON public.suspicious_activity_log FOR ALL TO authenticated
    USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
  REVOKE ALL ON TABLE public.suspicious_activity_log FROM anon;
END $$;

-- supplier_orders / supplier_products / supplier_materials: tighten roles
DO $$
BEGIN
  IF to_regclass('public.supplier_orders') IS NOT NULL THEN
    PERFORM public._drop_all_policies('public', 'supplier_orders');
    CREATE POLICY "supplier_orders: customer creates own" ON public.supplier_orders FOR INSERT TO authenticated
      WITH CHECK (customer_id = auth.uid());
    CREATE POLICY "supplier_orders: parties read" ON public.supplier_orders FOR SELECT TO authenticated
      USING (customer_id = auth.uid()
             OR supplier_id IN (SELECT id FROM public.supplier_profiles WHERE user_id = auth.uid())
             OR public.has_role(auth.uid(), 'admin'));
    CREATE POLICY "supplier_orders: parties update" ON public.supplier_orders FOR UPDATE TO authenticated
      USING (customer_id = auth.uid() OR supplier_id IN (SELECT id FROM public.supplier_profiles WHERE user_id = auth.uid()))
      WITH CHECK (customer_id = auth.uid() OR supplier_id IN (SELECT id FROM public.supplier_profiles WHERE user_id = auth.uid()));
    REVOKE ALL ON TABLE public.supplier_orders FROM anon;
  END IF;
  IF to_regclass('public.supplier_materials') IS NOT NULL THEN
    REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLE public.supplier_materials FROM anon;
  END IF;
  IF to_regclass('public.supplier_products') IS NOT NULL THEN
    REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLE public.supplier_products FROM anon;
  END IF;
END $$;
