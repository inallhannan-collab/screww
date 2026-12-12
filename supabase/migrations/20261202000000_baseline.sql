-- =============================================================================
-- BASELINE SCHEMA (2026-12-02): the full, hardened schema in one file.
-- =============================================================================
-- Generated with `supabase db dump --schema public` from a local database built as
--   legacy SQL (supabase/archive/**) + supabase/deploy/2026-12-security-hardening/*
-- plus the auth trigger, storage buckets and storage policies appended at the end.
-- New environments apply only this file. Production reaches the same state by running
-- the deploy scripts once, then: supabase migration repair --status applied 20261202000000
-- (see supabase/deploy/2026-12-security-hardening/README.md).
-- From now on, every schema change is a new file in supabase/migrations/.




-- Supabase projects grant ALL on new tables/functions/sequences in public to anon,
-- authenticated and service_role by default. pg_dump only emits the *explicit* grants
-- below (column-level SELECT on job_posts, RPCs revoked from anon, ...), so clear the
-- defaults first; otherwise every object would end up fully granted.
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON TABLES    FROM anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM PUBLIC, anon, authenticated, service_role;

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;


CREATE SCHEMA IF NOT EXISTS "public";


ALTER SCHEMA "public" OWNER TO "pg_database_owner";


COMMENT ON SCHEMA "public" IS 'standard public schema';



CREATE TYPE "public"."app_role" AS ENUM (
    'homeowner',
    'contractor',
    'admin',
    'supplier'
);


ALTER TYPE "public"."app_role" OWNER TO "postgres";


CREATE TYPE "public"."contractor_category" AS ENUM (
    'mason',
    'carpenter',
    'painter',
    'electrician',
    'plumber',
    'interior_designer',
    'architect',
    'welder',
    'tiler',
    'roofer',
    'general'
);


ALTER TYPE "public"."contractor_category" OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."_drop_all_policies"("_schema" "text", "_table" "text") RETURNS "void"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
DECLARE r record;
BEGIN
  FOR r IN SELECT policyname FROM pg_catalog.pg_policies WHERE schemaname = _schema AND tablename = _table
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON %I.%I', r.policyname, _schema, _table);
  END LOOP;
END;
$$;


ALTER FUNCTION "public"."_drop_all_policies"("_schema" "text", "_table" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."auth_find_accounts_by_phone"("_phone" "text") RETURNS TABLE("user_id" "uuid", "email" "text", "match" "text")
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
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


ALTER FUNCTION "public"."auth_find_accounts_by_phone"("_phone" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."auth_otp_consume"("_phone" "text", "_code_hash" "text", "_max_attempts" integer DEFAULT 5) RETURNS "text"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
DECLARE c public.auth_otp_challenges%ROWTYPE;
BEGIN
  SELECT * INTO c
  FROM public.auth_otp_challenges
  WHERE phone = _phone AND consumed_at IS NULL
  ORDER BY created_at DESC
  LIMIT 1
  FOR UPDATE;

  IF NOT FOUND OR c.expires_at <= now() THEN
    RETURN 'expired';
  END IF;
  IF c.attempts >= _max_attempts THEN
    RETURN 'locked';
  END IF;

  IF c.code_hash = _code_hash THEN
    UPDATE public.auth_otp_challenges SET consumed_at = now() WHERE id = c.id;
    RETURN 'ok';
  END IF;

  UPDATE public.auth_otp_challenges SET attempts = attempts + 1 WHERE id = c.id;
  IF c.attempts + 1 >= _max_attempts THEN
    UPDATE public.auth_otp_challenges SET consumed_at = now() WHERE id = c.id;
    RETURN 'locked';
  END IF;
  RETURN 'invalid';
END;
$$;


ALTER FUNCTION "public"."auth_otp_consume"("_phone" "text", "_code_hash" "text", "_max_attempts" integer) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."auth_otp_create"("_phone" "text", "_code_hash" "text", "_ttl_seconds" integer, "_ip" "text") RETURNS "uuid"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
DECLARE new_id uuid;
BEGIN
  UPDATE public.auth_otp_challenges
     SET consumed_at = now()
   WHERE phone = _phone AND consumed_at IS NULL;

  INSERT INTO public.auth_otp_challenges (phone, code_hash, expires_at, ip)
  VALUES (_phone, _code_hash, now() + make_interval(secs => _ttl_seconds), _ip)
  RETURNING id INTO new_id;
  RETURN new_id;
END;
$$;


ALTER FUNCTION "public"."auth_otp_create"("_phone" "text", "_code_hash" "text", "_ttl_seconds" integer, "_ip" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."auth_rate_limit_hit"("_bucket" "text", "_window_seconds" integer, "_max" integer) RETURNS boolean
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
DECLARE n integer;
BEGIN
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(_bucket));
  SELECT count(*) INTO n
  FROM public.auth_rate_events
  WHERE bucket = _bucket AND created_at > now() - make_interval(secs => _window_seconds);
  IF n >= _max THEN
    RETURN false;
  END IF;
  INSERT INTO public.auth_rate_events (bucket) VALUES (_bucket);
  -- housekeeping: keep the table small
  IF random() < 0.02 THEN
    DELETE FROM public.auth_rate_events WHERE created_at < now() - interval '2 days';
    DELETE FROM public.auth_otp_challenges WHERE created_at < now() - interval '2 days';
  END IF;
  RETURN true;
END;
$$;


ALTER FUNCTION "public"."auth_rate_limit_hit"("_bucket" "text", "_window_seconds" integer, "_max" integer) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."contractor_profiles_extract_private"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $_$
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
$_$;


ALTER FUNCTION "public"."contractor_profiles_extract_private"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."create_notification"("_target" "uuid", "_type" "text", "_title" "text", "_message" "text", "_link" "text" DEFAULT ''::"text", "_data" "jsonb" DEFAULT '{}'::"jsonb") RETURNS "uuid"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $_$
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
$_$;


ALTER FUNCTION "public"."create_notification"("_target" "uuid", "_type" "text", "_title" "text", "_message" "text", "_link" "text", "_data" "jsonb") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."delete_user_account"("target_user_id" "uuid") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $_$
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
$_$;


ALTER FUNCTION "public"."delete_user_account"("target_user_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."feed_post_stats"("_post_ids" "text"[]) RETURNS TABLE("post_id" "text", "likes_count" bigint, "comments_count" bigint, "liked_by_me" boolean)
    LANGUAGE "sql" STABLE
    SET "search_path" TO ''
    AS $$
  SELECT p.post_id,
         (SELECT count(*) FROM public.feed_post_likes l WHERE l.post_id = p.post_id),
         (SELECT count(*) FROM public.feed_post_comments c WHERE c.post_id = p.post_id),
         EXISTS (SELECT 1 FROM public.feed_post_likes l WHERE l.post_id = p.post_id AND l.user_id = auth.uid())
  FROM unnest(_post_ids) AS p(post_id)
$$;


ALTER FUNCTION "public"."feed_post_stats"("_post_ids" "text"[]) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."get_contractor_contact"("_contractor_id" "uuid") RETURNS "text"
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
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


ALTER FUNCTION "public"."get_contractor_contact"("_contractor_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."get_job_contact"("_job_id" "uuid") RETURNS "text"
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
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


ALTER FUNCTION "public"."get_job_contact"("_job_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."get_job_contacts"("_job_ids" "uuid"[]) RETURNS TABLE("job_id" "uuid", "homeowner_phone" "text")
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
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


ALTER FUNCTION "public"."get_job_contacts"("_job_ids" "uuid"[]) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."get_my_experience_client_phones"() RETURNS TABLE("id" "uuid", "client_phone" "text")
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
  SELECT e.id, e.client_phone
  FROM public.contractor_project_experiences e
  WHERE auth.uid() IS NOT NULL
    AND (e.contractor_id = auth.uid()
         OR e.contractor_id IN (SELECT id FROM public.contractor_profiles WHERE user_id = auth.uid()))
$$;


ALTER FUNCTION "public"."get_my_experience_client_phones"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."get_my_supplier_docs_url"() RETURNS "text"
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
  SELECT verification_docs_url FROM public.supplier_profiles WHERE user_id = auth.uid() LIMIT 1
$$;


ALTER FUNCTION "public"."get_my_supplier_docs_url"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."guard_privileged_columns"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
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


ALTER FUNCTION "public"."guard_privileged_columns"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."handle_new_user"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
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


ALTER FUNCTION "public"."handle_new_user"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."has_role"("_user_id" "uuid", "_role" "public"."app_role") RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role
  )
$$;


ALTER FUNCTION "public"."has_role"("_user_id" "uuid", "_role" "public"."app_role") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."is_admin"() RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
  SELECT COALESCE(public.has_role(auth.uid(), 'admin'::public.app_role), false)
$$;


ALTER FUNCTION "public"."is_admin"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."save_contractor_profile_direct"("p_business_name" "text" DEFAULT NULL::"text", "p_category" "text" DEFAULT NULL::"text", "p_bio" "text" DEFAULT NULL::"text", "p_years_experience" integer DEFAULT NULL::integer, "p_pricing_min" numeric DEFAULT NULL::numeric, "p_pricing_max" numeric DEFAULT NULL::numeric, "p_pricing_unit" "text" DEFAULT NULL::"text", "p_areas_served" "text"[] DEFAULT NULL::"text"[], "p_avatar_url" "text" DEFAULT NULL::"text", "p_banner_url" "text" DEFAULT NULL::"text", "p_portfolio_images" "text"[] DEFAULT NULL::"text"[], "p_reference_contacts" "jsonb" DEFAULT NULL::"jsonb", "p_onboarding_completed" boolean DEFAULT NULL::boolean) RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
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


ALTER FUNCTION "public"."save_contractor_profile_direct"("p_business_name" "text", "p_category" "text", "p_bio" "text", "p_years_experience" integer, "p_pricing_min" numeric, "p_pricing_max" numeric, "p_pricing_unit" "text", "p_areas_served" "text"[], "p_avatar_url" "text", "p_banner_url" "text", "p_portfolio_images" "text"[], "p_reference_contacts" "jsonb", "p_onboarding_completed" boolean) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."update_job_interested_count"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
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


ALTER FUNCTION "public"."update_job_interested_count"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."update_updated_at_column"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."update_updated_at_column"() OWNER TO "postgres";

SET default_tablespace = '';

SET default_table_access_method = "heap";


CREATE TABLE IF NOT EXISTS "public"."auth_otp_challenges" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "phone" "text" NOT NULL,
    "code_hash" "text" NOT NULL,
    "attempts" integer DEFAULT 0 NOT NULL,
    "expires_at" timestamp with time zone NOT NULL,
    "consumed_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "ip" "text"
);


ALTER TABLE "public"."auth_otp_challenges" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."auth_rate_events" (
    "id" bigint NOT NULL,
    "bucket" "text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."auth_rate_events" OWNER TO "postgres";


ALTER TABLE "public"."auth_rate_events" ALTER COLUMN "id" ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME "public"."auth_rate_events_id_seq"
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);



CREATE TABLE IF NOT EXISTS "public"."contractor_kyc" (
    "user_id" "uuid" NOT NULL,
    "aadhar_number" "text",
    "govt_id_url" "text",
    "business_registration_url" "text",
    "reference_details" "text",
    "contact_phone" "text",
    "additional_phones" "text"[] DEFAULT '{}'::"text"[] NOT NULL,
    "extra" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."contractor_kyc" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."contractor_portfolio" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "contractor_id" "uuid" NOT NULL,
    "title" "text" DEFAULT ''::"text" NOT NULL,
    "description" "text" DEFAULT ''::"text",
    "image_url" "text" NOT NULL,
    "is_before" boolean DEFAULT false,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."contractor_portfolio" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."contractor_profiles" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "business_name" "text" DEFAULT ''::"text" NOT NULL,
    "approval_status" "text" DEFAULT 'pending'::"text" NOT NULL,
    "category" "public"."contractor_category" DEFAULT 'general'::"public"."contractor_category" NOT NULL,
    "years_experience" integer DEFAULT 0,
    "areas_served" "text"[] DEFAULT '{}'::"text"[],
    "pricing_min" numeric DEFAULT 0,
    "pricing_max" numeric DEFAULT 0,
    "bio" "text" DEFAULT ''::"text",
    "reference_contacts" "jsonb" DEFAULT '[]'::"jsonb",
    "verification_level" integer DEFAULT 1,
    "trust_score" numeric DEFAULT 0,
    "is_verified" boolean DEFAULT false,
    "onboarding_completed" boolean DEFAULT false,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "portfolio_images" "text"[] DEFAULT '{}'::"text"[],
    "address" "text",
    "city" "text",
    "banner_url" "text" DEFAULT ''::"text"
);


ALTER TABLE "public"."contractor_profiles" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."contractor_project_experiences" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "contractor_id" "uuid" NOT NULL,
    "project_title" "text" NOT NULL,
    "project_type" "text" DEFAULT 'Residential Construction'::"text" NOT NULL,
    "description" "text",
    "start_month" integer NOT NULL,
    "start_year" integer NOT NULL,
    "end_month" integer,
    "end_year" integer,
    "is_ongoing" boolean DEFAULT false NOT NULL,
    "client_name" "text",
    "client_phone" "text",
    "project_location" "text",
    "project_budget" numeric,
    "project_images" "text"[] DEFAULT ARRAY[]::"text"[],
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "contractor_project_experiences_end_month_check" CHECK ((("end_month" IS NULL) OR (("end_month" >= 1) AND ("end_month" <= 12)))),
    CONSTRAINT "contractor_project_experiences_end_year_check" CHECK ((("end_year" IS NULL) OR (("end_year" >= 1950) AND ("end_year" <= 2100)))),
    CONSTRAINT "contractor_project_experiences_start_month_check" CHECK ((("start_month" >= 1) AND ("start_month" <= 12))),
    CONSTRAINT "contractor_project_experiences_start_year_check" CHECK ((("start_year" >= 1950) AND ("start_year" <= 2100)))
);


ALTER TABLE "public"."contractor_project_experiences" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."contractor_reviews" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "project_request_id" "uuid",
    "contractor_id" "uuid",
    "homeowner_id" "uuid",
    "rating" integer NOT NULL,
    "feedback" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "contractor_reviews_rating_check" CHECK ((("rating" >= 1) AND ("rating" <= 5)))
);


ALTER TABLE "public"."contractor_reviews" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."feed_post_comments" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "post_id" "text" NOT NULL,
    "user_id" "uuid" DEFAULT "auth"."uid"() NOT NULL,
    "contractor_id" "uuid",
    "author_name" "text" DEFAULT ''::"text" NOT NULL,
    "body" "text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "feed_post_comments_author_name_check" CHECK (("char_length"("author_name") <= 120)),
    CONSTRAINT "feed_post_comments_body_check" CHECK ((("char_length"("body") >= 1) AND ("char_length"("body") <= 2000))),
    CONSTRAINT "feed_post_comments_post_id_check" CHECK ((("char_length"("post_id") >= 1) AND ("char_length"("post_id") <= 200)))
);


ALTER TABLE "public"."feed_post_comments" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."feed_post_likes" (
    "post_id" "text" NOT NULL,
    "user_id" "uuid" DEFAULT "auth"."uid"() NOT NULL,
    "contractor_id" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "feed_post_likes_post_id_check" CHECK ((("char_length"("post_id") >= 1) AND ("char_length"("post_id") <= 200)))
);


ALTER TABLE "public"."feed_post_likes" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."job_interests" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "job_id" "uuid" NOT NULL,
    "contractor_id" "uuid" NOT NULL,
    "message" "text" DEFAULT ''::"text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."job_interests" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."job_posts" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "homeowner_id" "uuid",
    "homeowner_name" "text" DEFAULT ''::"text",
    "homeowner_phone" "text" DEFAULT ''::"text",
    "title" "text" DEFAULT ''::"text" NOT NULL,
    "description" "text" DEFAULT ''::"text",
    "trade_needed" "text" DEFAULT 'general'::"text" NOT NULL,
    "city" "text" DEFAULT ''::"text" NOT NULL,
    "budget_range" "text" DEFAULT ''::"text",
    "urgency" "text" DEFAULT 'Flexible'::"text",
    "post_type" "text" DEFAULT 'contractor'::"text",
    "visibility" "text" DEFAULT 'public'::"text",
    "status" "text" DEFAULT 'open'::"text",
    "interested_count" integer DEFAULT 0,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "user_id" "uuid"
);


ALTER TABLE "public"."job_posts" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."notifications" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid",
    "type" "text" DEFAULT 'general'::"text" NOT NULL,
    "title" "text" NOT NULL,
    "message" "text" NOT NULL,
    "link" "text" DEFAULT ''::"text",
    "data" "jsonb" DEFAULT '{}'::"jsonb",
    "is_read" boolean DEFAULT false NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."notifications" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."profile_views" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "target_id" "uuid" NOT NULL,
    "target_type" "text" DEFAULT 'contractor'::"text" NOT NULL,
    "target_user_id" "uuid",
    "viewer_id" "uuid",
    "viewer_name" "text" DEFAULT 'Anonymous Visitor'::"text",
    "viewer_role" "text" DEFAULT 'visitor'::"text",
    "viewer_location" "text" DEFAULT ''::"text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."profile_views" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."profiles" (
    "id" "uuid" NOT NULL,
    "full_name" "text" DEFAULT ''::"text" NOT NULL,
    "phone" "text" DEFAULT ''::"text",
    "email" "text" DEFAULT ''::"text",
    "location" "text" DEFAULT ''::"text",
    "avatar_url" "text" DEFAULT ''::"text",
    "budget_range" "text" DEFAULT ''::"text",
    "project_type" "text" DEFAULT ''::"text",
    "is_blocked" boolean DEFAULT false NOT NULL,
    "is_suspicious" boolean DEFAULT false NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."profiles" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."project_requests" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "homeowner_id" "uuid",
    "contractor_id" "uuid" NOT NULL,
    "title" "text" NOT NULL,
    "description" "text",
    "status" "text" NOT NULL,
    "price_estimate" numeric,
    "start_date" timestamp with time zone,
    "end_date" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "customer_name" "text",
    "customer_email" "text",
    "customer_phone" "text",
    CONSTRAINT "project_requests_status_check" CHECK (("status" = ANY (ARRAY['pending'::"text", 'accepted'::"text", 'rejected'::"text", 'in_progress'::"text", 'completed'::"text", 'completion_requested'::"text", 'concern_raised'::"text"])))
);


ALTER TABLE "public"."project_requests" OWNER TO "postgres";


CREATE OR REPLACE VIEW "public"."public_contractor_project_experiences" AS
 SELECT "id",
    "contractor_id",
    "project_title",
    "project_type",
    "description",
    "start_month",
    "start_year",
    "end_month",
    "end_year",
    "is_ongoing",
    "client_name",
    "project_location",
    "project_budget",
    "project_images",
    "created_at",
    "updated_at"
   FROM "public"."contractor_project_experiences";


ALTER VIEW "public"."public_contractor_project_experiences" OWNER TO "postgres";


CREATE OR REPLACE VIEW "public"."public_profiles" WITH ("security_invoker"='false') AS
 SELECT "id",
    "full_name",
    "avatar_url",
    "created_at"
   FROM "public"."profiles" "p";


ALTER VIEW "public"."public_profiles" OWNER TO "postgres";


COMMENT ON VIEW "public"."public_profiles" IS 'Public, display-safe profile fields (no email/phone). Use for other users.';



CREATE TABLE IF NOT EXISTS "public"."supplier_materials" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "supplier_id" "uuid" NOT NULL,
    "name" "text" NOT NULL,
    "is_out_of_stock" boolean DEFAULT false,
    "created_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL
);


ALTER TABLE "public"."supplier_materials" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."supplier_orders" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "supplier_id" "uuid" NOT NULL,
    "customer_id" "uuid" NOT NULL,
    "product_id" "uuid" NOT NULL,
    "quantity" numeric DEFAULT 1 NOT NULL,
    "total_price" numeric NOT NULL,
    "status" "text" NOT NULL,
    "delivery_address" "text" DEFAULT ''::"text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "supplier_orders_status_check" CHECK (("status" = ANY (ARRAY['pending'::"text", 'accepted'::"text", 'rejected'::"text", 'fulfilled'::"text"])))
);


ALTER TABLE "public"."supplier_orders" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."supplier_products" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "supplier_id" "uuid" NOT NULL,
    "name" "text" NOT NULL,
    "description" "text" DEFAULT ''::"text",
    "category" "text" NOT NULL,
    "price" numeric DEFAULT 0 NOT NULL,
    "unit" "text" DEFAULT 'unit'::"text" NOT NULL,
    "in_stock" boolean DEFAULT true,
    "image_url" "text" DEFAULT ''::"text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."supplier_products" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."supplier_profiles" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "business_name" "text" DEFAULT ''::"text" NOT NULL,
    "approval_status" "text" DEFAULT 'pending'::"text" NOT NULL,
    "phone" "text" DEFAULT ''::"text",
    "location" "text" DEFAULT ''::"text",
    "verification_docs_url" "text" DEFAULT ''::"text",
    "is_verified" boolean DEFAULT false,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "portfolio_images" "text"[] DEFAULT '{}'::"text"[],
    "logo_url" "text",
    "display_photo_url" "text",
    "delivery_time" "text",
    "business_photo_url" "text",
    "onboarding_completed" boolean DEFAULT false,
    "bio" "text",
    "areas_served" "text"[] DEFAULT '{}'::"text"[]
);


ALTER TABLE "public"."supplier_profiles" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."supplier_requests" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "supplier_id" "uuid" NOT NULL,
    "customer_id" "uuid",
    "customer_name" "text",
    "customer_email" "text",
    "customer_phone" "text",
    "type" "text" NOT NULL,
    "status" "text" DEFAULT 'pending'::"text",
    "message" "text",
    "created_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL
);


ALTER TABLE "public"."supplier_requests" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."supplier_reviews" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "supplier_request_id" "uuid",
    "supplier_id" "uuid",
    "homeowner_id" "uuid",
    "rating" integer NOT NULL,
    "feedback" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "supplier_reviews_rating_check" CHECK ((("rating" >= 1) AND ("rating" <= 5)))
);


ALTER TABLE "public"."supplier_reviews" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."support_tickets" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "ticket_number" "text",
    "user_id" "uuid",
    "user_email" "text",
    "user_phone" "text",
    "subject" "text" DEFAULT ''::"text" NOT NULL,
    "category" "text" DEFAULT 'General'::"text",
    "priority" "text" DEFAULT 'Medium'::"text",
    "message" "text" DEFAULT ''::"text" NOT NULL,
    "status" "text" DEFAULT 'under_review'::"text" NOT NULL,
    "admin_reply" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."support_tickets" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."suspicious_activity_log" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid",
    "activity_type" "text" NOT NULL,
    "description" "text",
    "ip_address" "text",
    "resolved" boolean DEFAULT false NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."suspicious_activity_log" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."trust_score_components" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "contractor_id" "uuid" NOT NULL,
    "identity_verification" numeric DEFAULT 0,
    "portfolio_quality" numeric DEFAULT 0,
    "customer_reviews" numeric DEFAULT 0,
    "on_time_completion" numeric DEFAULT 0,
    "response_time" numeric DEFAULT 0,
    "dispute_penalty" numeric DEFAULT 0,
    "calculated_score" numeric DEFAULT 0,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."trust_score_components" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."user_roles" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "role" "public"."app_role" NOT NULL
);


ALTER TABLE "public"."user_roles" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."verified_phones" (
    "user_id" "uuid" NOT NULL,
    "phone" "text" NOT NULL,
    "kind" "text" NOT NULL,
    "verified_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "verified_phones_kind_check" CHECK (("kind" = ANY (ARRAY['primary'::"text", 'additional'::"text"])))
);


ALTER TABLE "public"."verified_phones" OWNER TO "postgres";


ALTER TABLE ONLY "public"."auth_otp_challenges"
    ADD CONSTRAINT "auth_otp_challenges_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."auth_rate_events"
    ADD CONSTRAINT "auth_rate_events_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."contractor_kyc"
    ADD CONSTRAINT "contractor_kyc_pkey" PRIMARY KEY ("user_id");



ALTER TABLE ONLY "public"."contractor_portfolio"
    ADD CONSTRAINT "contractor_portfolio_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."contractor_profiles"
    ADD CONSTRAINT "contractor_profiles_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."contractor_profiles"
    ADD CONSTRAINT "contractor_profiles_user_id_key" UNIQUE ("user_id");



ALTER TABLE ONLY "public"."contractor_project_experiences"
    ADD CONSTRAINT "contractor_project_experiences_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."contractor_reviews"
    ADD CONSTRAINT "contractor_reviews_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."contractor_reviews"
    ADD CONSTRAINT "contractor_reviews_project_request_id_key" UNIQUE ("project_request_id");



ALTER TABLE ONLY "public"."feed_post_comments"
    ADD CONSTRAINT "feed_post_comments_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."feed_post_likes"
    ADD CONSTRAINT "feed_post_likes_pkey" PRIMARY KEY ("post_id", "user_id");



ALTER TABLE ONLY "public"."job_interests"
    ADD CONSTRAINT "job_interests_job_id_contractor_id_key" UNIQUE ("job_id", "contractor_id");



ALTER TABLE ONLY "public"."job_interests"
    ADD CONSTRAINT "job_interests_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."job_posts"
    ADD CONSTRAINT "job_posts_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."notifications"
    ADD CONSTRAINT "notifications_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."profile_views"
    ADD CONSTRAINT "profile_views_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."profiles"
    ADD CONSTRAINT "profiles_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."project_requests"
    ADD CONSTRAINT "project_requests_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."supplier_materials"
    ADD CONSTRAINT "supplier_materials_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."supplier_orders"
    ADD CONSTRAINT "supplier_orders_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."supplier_products"
    ADD CONSTRAINT "supplier_products_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."supplier_profiles"
    ADD CONSTRAINT "supplier_profiles_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."supplier_profiles"
    ADD CONSTRAINT "supplier_profiles_user_id_key" UNIQUE ("user_id");



ALTER TABLE ONLY "public"."supplier_requests"
    ADD CONSTRAINT "supplier_requests_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."supplier_reviews"
    ADD CONSTRAINT "supplier_reviews_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."supplier_reviews"
    ADD CONSTRAINT "supplier_reviews_supplier_request_id_key" UNIQUE ("supplier_request_id");



ALTER TABLE ONLY "public"."support_tickets"
    ADD CONSTRAINT "support_tickets_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."suspicious_activity_log"
    ADD CONSTRAINT "suspicious_activity_log_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."trust_score_components"
    ADD CONSTRAINT "trust_score_components_contractor_id_key" UNIQUE ("contractor_id");



ALTER TABLE ONLY "public"."trust_score_components"
    ADD CONSTRAINT "trust_score_components_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."user_roles"
    ADD CONSTRAINT "user_roles_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."user_roles"
    ADD CONSTRAINT "user_roles_user_id_role_key" UNIQUE ("user_id", "role");



ALTER TABLE ONLY "public"."verified_phones"
    ADD CONSTRAINT "verified_phones_pkey" PRIMARY KEY ("user_id", "phone", "kind");



CREATE INDEX "auth_otp_challenges_phone_idx" ON "public"."auth_otp_challenges" USING "btree" ("phone", "created_at" DESC);



CREATE INDEX "auth_rate_events_bucket_idx" ON "public"."auth_rate_events" USING "btree" ("bucket", "created_at" DESC);



CREATE UNIQUE INDEX "contractor_reviews_unique_user_idx" ON "public"."contractor_reviews" USING "btree" ("contractor_id", "homeowner_id");



CREATE INDEX "feed_post_comments_post_idx" ON "public"."feed_post_comments" USING "btree" ("post_id", "created_at" DESC);



CREATE INDEX "feed_post_likes_post_idx" ON "public"."feed_post_likes" USING "btree" ("post_id");



CREATE INDEX "idx_contractor_proj_exp_contractor_id" ON "public"."contractor_project_experiences" USING "btree" ("contractor_id");



CREATE INDEX "idx_contractor_proj_exp_timeline" ON "public"."contractor_project_experiences" USING "btree" ("is_ongoing" DESC, "end_year" DESC, "end_month" DESC, "start_year" DESC, "start_month" DESC);



CREATE INDEX "idx_notifications_created_at" ON "public"."notifications" USING "btree" ("created_at" DESC);



CREATE INDEX "idx_notifications_user_id" ON "public"."notifications" USING "btree" ("user_id");



CREATE INDEX "idx_profile_views_created_at" ON "public"."profile_views" USING "btree" ("created_at" DESC);



CREATE INDEX "idx_profile_views_target_id" ON "public"."profile_views" USING "btree" ("target_id");



CREATE INDEX "idx_profile_views_target_user_id" ON "public"."profile_views" USING "btree" ("target_user_id");



CREATE INDEX "idx_supplier_materials_created_at" ON "public"."supplier_materials" USING "btree" ("created_at" DESC);



CREATE INDEX "idx_supplier_materials_supplier_id" ON "public"."supplier_materials" USING "btree" ("supplier_id");



CREATE INDEX "idx_supplier_requests_created_at" ON "public"."supplier_requests" USING "btree" ("created_at" DESC);



CREATE INDEX "idx_supplier_requests_supplier_id" ON "public"."supplier_requests" USING "btree" ("supplier_id");



CREATE INDEX "verified_phones_phone_idx" ON "public"."verified_phones" USING "btree" ("phone");



CREATE OR REPLACE TRIGGER "contractor_profiles_extract_private" BEFORE INSERT OR UPDATE OF "reference_contacts" ON "public"."contractor_profiles" FOR EACH ROW EXECUTE FUNCTION "public"."contractor_profiles_extract_private"();



CREATE OR REPLACE TRIGGER "guard_contractor_profiles_privileged" BEFORE INSERT OR UPDATE ON "public"."contractor_profiles" FOR EACH ROW EXECUTE FUNCTION "public"."guard_privileged_columns"('is_verified', 'trust_score', 'verification_level', 'approval_status');



CREATE OR REPLACE TRIGGER "guard_profiles_privileged" BEFORE INSERT OR UPDATE ON "public"."profiles" FOR EACH ROW EXECUTE FUNCTION "public"."guard_privileged_columns"('is_blocked', 'is_suspicious');



CREATE OR REPLACE TRIGGER "guard_supplier_profiles_privileged" BEFORE INSERT OR UPDATE ON "public"."supplier_profiles" FOR EACH ROW EXECUTE FUNCTION "public"."guard_privileged_columns"('is_verified', 'approval_status');



CREATE OR REPLACE TRIGGER "on_job_interest_change" AFTER INSERT OR DELETE ON "public"."job_interests" FOR EACH ROW EXECUTE FUNCTION "public"."update_job_interested_count"();



CREATE OR REPLACE TRIGGER "update_supplier_materials_updated_at" BEFORE UPDATE ON "public"."supplier_materials" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_supplier_requests_updated_at" BEFORE UPDATE ON "public"."supplier_requests" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



ALTER TABLE ONLY "public"."contractor_kyc"
    ADD CONSTRAINT "contractor_kyc_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."contractor_portfolio"
    ADD CONSTRAINT "contractor_portfolio_contractor_id_fkey" FOREIGN KEY ("contractor_id") REFERENCES "public"."contractor_profiles"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."contractor_profiles"
    ADD CONSTRAINT "contractor_profiles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."profiles"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."contractor_reviews"
    ADD CONSTRAINT "contractor_reviews_contractor_id_fkey" FOREIGN KEY ("contractor_id") REFERENCES "public"."contractor_profiles"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."contractor_reviews"
    ADD CONSTRAINT "contractor_reviews_homeowner_id_fkey" FOREIGN KEY ("homeowner_id") REFERENCES "public"."profiles"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."contractor_reviews"
    ADD CONSTRAINT "contractor_reviews_project_request_id_fkey" FOREIGN KEY ("project_request_id") REFERENCES "public"."project_requests"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."feed_post_comments"
    ADD CONSTRAINT "feed_post_comments_contractor_id_fkey" FOREIGN KEY ("contractor_id") REFERENCES "public"."contractor_profiles"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."feed_post_comments"
    ADD CONSTRAINT "feed_post_comments_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."feed_post_likes"
    ADD CONSTRAINT "feed_post_likes_contractor_id_fkey" FOREIGN KEY ("contractor_id") REFERENCES "public"."contractor_profiles"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."feed_post_likes"
    ADD CONSTRAINT "feed_post_likes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."job_interests"
    ADD CONSTRAINT "job_interests_job_id_fkey" FOREIGN KEY ("job_id") REFERENCES "public"."job_posts"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."job_posts"
    ADD CONSTRAINT "job_posts_homeowner_id_fkey" FOREIGN KEY ("homeowner_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."job_posts"
    ADD CONSTRAINT "job_posts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."notifications"
    ADD CONSTRAINT "notifications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."profile_views"
    ADD CONSTRAINT "profile_views_target_user_id_fkey" FOREIGN KEY ("target_user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."profile_views"
    ADD CONSTRAINT "profile_views_viewer_id_fkey" FOREIGN KEY ("viewer_id") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."profiles"
    ADD CONSTRAINT "profiles_id_fkey" FOREIGN KEY ("id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."project_requests"
    ADD CONSTRAINT "project_requests_contractor_id_fkey" FOREIGN KEY ("contractor_id") REFERENCES "public"."contractor_profiles"("id");



ALTER TABLE ONLY "public"."project_requests"
    ADD CONSTRAINT "project_requests_homeowner_id_fkey" FOREIGN KEY ("homeowner_id") REFERENCES "public"."profiles"("id");



ALTER TABLE ONLY "public"."supplier_materials"
    ADD CONSTRAINT "supplier_materials_supplier_id_fkey" FOREIGN KEY ("supplier_id") REFERENCES "public"."supplier_profiles"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."supplier_orders"
    ADD CONSTRAINT "supplier_orders_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "public"."profiles"("id");



ALTER TABLE ONLY "public"."supplier_orders"
    ADD CONSTRAINT "supplier_orders_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "public"."supplier_products"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."supplier_orders"
    ADD CONSTRAINT "supplier_orders_supplier_id_fkey" FOREIGN KEY ("supplier_id") REFERENCES "public"."supplier_profiles"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."supplier_products"
    ADD CONSTRAINT "supplier_products_supplier_id_fkey" FOREIGN KEY ("supplier_id") REFERENCES "public"."supplier_profiles"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."supplier_profiles"
    ADD CONSTRAINT "supplier_profiles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."profiles"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."supplier_requests"
    ADD CONSTRAINT "supplier_requests_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."supplier_requests"
    ADD CONSTRAINT "supplier_requests_supplier_id_fkey" FOREIGN KEY ("supplier_id") REFERENCES "public"."supplier_profiles"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."supplier_reviews"
    ADD CONSTRAINT "supplier_reviews_homeowner_id_fkey" FOREIGN KEY ("homeowner_id") REFERENCES "public"."profiles"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."supplier_reviews"
    ADD CONSTRAINT "supplier_reviews_supplier_id_fkey" FOREIGN KEY ("supplier_id") REFERENCES "public"."supplier_profiles"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."supplier_reviews"
    ADD CONSTRAINT "supplier_reviews_supplier_request_id_fkey" FOREIGN KEY ("supplier_request_id") REFERENCES "public"."supplier_requests"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."support_tickets"
    ADD CONSTRAINT "support_tickets_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."suspicious_activity_log"
    ADD CONSTRAINT "suspicious_activity_log_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."trust_score_components"
    ADD CONSTRAINT "trust_score_components_contractor_id_fkey" FOREIGN KEY ("contractor_id") REFERENCES "public"."contractor_profiles"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."user_roles"
    ADD CONSTRAINT "user_roles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."verified_phones"
    ADD CONSTRAINT "verified_phones_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



CREATE POLICY "Anyone can view supplier materials" ON "public"."supplier_materials" FOR SELECT USING (true);



CREATE POLICY "Public can read approved products" ON "public"."supplier_products" FOR SELECT USING ((("supplier_id" IN ( SELECT "supplier_profiles"."id"
   FROM "public"."supplier_profiles"
  WHERE ("supplier_profiles"."approval_status" = 'approved'::"text"))) OR ("supplier_id" IN ( SELECT "supplier_profiles"."id"
   FROM "public"."supplier_profiles"
  WHERE ("supplier_profiles"."user_id" = "auth"."uid"()))) OR "public"."has_role"("auth"."uid"(), 'admin'::"public"."app_role")));



CREATE POLICY "Suppliers can manage own products" ON "public"."supplier_products" TO "authenticated" USING (("supplier_id" IN ( SELECT "supplier_profiles"."id"
   FROM "public"."supplier_profiles"
  WHERE ("supplier_profiles"."user_id" = "auth"."uid"())))) WITH CHECK (("supplier_id" IN ( SELECT "supplier_profiles"."id"
   FROM "public"."supplier_profiles"
  WHERE ("supplier_profiles"."user_id" = "auth"."uid"()))));



CREATE POLICY "Suppliers can manage their own materials" ON "public"."supplier_materials" TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."supplier_profiles"
  WHERE (("supplier_profiles"."id" = "supplier_materials"."supplier_id") AND ("supplier_profiles"."user_id" = "auth"."uid"())))));



ALTER TABLE "public"."auth_otp_challenges" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."auth_rate_events" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."contractor_kyc" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "contractor_kyc: admins manage all" ON "public"."contractor_kyc" TO "authenticated" USING ("public"."has_role"("auth"."uid"(), 'admin'::"public"."app_role")) WITH CHECK ("public"."has_role"("auth"."uid"(), 'admin'::"public"."app_role"));



CREATE POLICY "contractor_kyc: owner inserts" ON "public"."contractor_kyc" FOR INSERT TO "authenticated" WITH CHECK (("user_id" = "auth"."uid"()));



CREATE POLICY "contractor_kyc: owner reads" ON "public"."contractor_kyc" FOR SELECT TO "authenticated" USING (("user_id" = "auth"."uid"()));



CREATE POLICY "contractor_kyc: owner updates" ON "public"."contractor_kyc" FOR UPDATE TO "authenticated" USING (("user_id" = "auth"."uid"())) WITH CHECK (("user_id" = "auth"."uid"()));



ALTER TABLE "public"."contractor_portfolio" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "contractor_portfolio: admins manage all" ON "public"."contractor_portfolio" TO "authenticated" USING ("public"."has_role"("auth"."uid"(), 'admin'::"public"."app_role")) WITH CHECK ("public"."has_role"("auth"."uid"(), 'admin'::"public"."app_role"));



CREATE POLICY "contractor_portfolio: owner manages" ON "public"."contractor_portfolio" TO "authenticated" USING (("contractor_id" IN ( SELECT "contractor_profiles"."id"
   FROM "public"."contractor_profiles"
  WHERE ("contractor_profiles"."user_id" = "auth"."uid"())))) WITH CHECK (("contractor_id" IN ( SELECT "contractor_profiles"."id"
   FROM "public"."contractor_profiles"
  WHERE ("contractor_profiles"."user_id" = "auth"."uid"()))));



CREATE POLICY "contractor_portfolio: public read" ON "public"."contractor_portfolio" FOR SELECT TO "authenticated", "anon" USING (true);



ALTER TABLE "public"."contractor_profiles" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "contractor_profiles: admins manage all" ON "public"."contractor_profiles" TO "authenticated" USING ("public"."has_role"("auth"."uid"(), 'admin'::"public"."app_role")) WITH CHECK ("public"."has_role"("auth"."uid"(), 'admin'::"public"."app_role"));



CREATE POLICY "contractor_profiles: insert own" ON "public"."contractor_profiles" FOR INSERT TO "authenticated" WITH CHECK (("user_id" = "auth"."uid"()));



CREATE POLICY "contractor_profiles: public read (display data only)" ON "public"."contractor_profiles" FOR SELECT TO "authenticated", "anon" USING (true);



CREATE POLICY "contractor_profiles: update own" ON "public"."contractor_profiles" FOR UPDATE TO "authenticated" USING (("user_id" = "auth"."uid"())) WITH CHECK (("user_id" = "auth"."uid"()));



ALTER TABLE "public"."contractor_project_experiences" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."contractor_reviews" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "contractor_reviews: admins manage all" ON "public"."contractor_reviews" TO "authenticated" USING ("public"."has_role"("auth"."uid"(), 'admin'::"public"."app_role")) WITH CHECK ("public"."has_role"("auth"."uid"(), 'admin'::"public"."app_role"));



CREATE POLICY "contractor_reviews: delete own" ON "public"."contractor_reviews" FOR DELETE TO "authenticated" USING (("homeowner_id" = "auth"."uid"()));



CREATE POLICY "contractor_reviews: insert own" ON "public"."contractor_reviews" FOR INSERT TO "authenticated" WITH CHECK ((("homeowner_id" = "auth"."uid"()) AND (NOT ("contractor_id" IN ( SELECT "contractor_profiles"."id"
   FROM "public"."contractor_profiles"
  WHERE ("contractor_profiles"."user_id" = "auth"."uid"()))))));



CREATE POLICY "contractor_reviews: public read" ON "public"."contractor_reviews" FOR SELECT TO "authenticated", "anon" USING (true);



CREATE POLICY "contractor_reviews: update own" ON "public"."contractor_reviews" FOR UPDATE TO "authenticated" USING (("homeowner_id" = "auth"."uid"())) WITH CHECK (("homeowner_id" = "auth"."uid"()));



CREATE POLICY "experiences: admins manage all" ON "public"."contractor_project_experiences" TO "authenticated" USING ("public"."has_role"("auth"."uid"(), 'admin'::"public"."app_role")) WITH CHECK ("public"."has_role"("auth"."uid"(), 'admin'::"public"."app_role"));



CREATE POLICY "experiences: owner manages" ON "public"."contractor_project_experiences" TO "authenticated" USING ((("contractor_id" = "auth"."uid"()) OR ("contractor_id" IN ( SELECT "contractor_profiles"."id"
   FROM "public"."contractor_profiles"
  WHERE ("contractor_profiles"."user_id" = "auth"."uid"()))))) WITH CHECK ((("contractor_id" = "auth"."uid"()) OR ("contractor_id" IN ( SELECT "contractor_profiles"."id"
   FROM "public"."contractor_profiles"
  WHERE ("contractor_profiles"."user_id" = "auth"."uid"())))));



CREATE POLICY "experiences: public read (client phone is column-protected)" ON "public"."contractor_project_experiences" FOR SELECT TO "authenticated", "anon" USING (true);



ALTER TABLE "public"."feed_post_comments" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "feed_post_comments: author, post owner or admin deletes" ON "public"."feed_post_comments" FOR DELETE TO "authenticated" USING ((("user_id" = "auth"."uid"()) OR ("contractor_id" IN ( SELECT "contractor_profiles"."id"
   FROM "public"."contractor_profiles"
  WHERE ("contractor_profiles"."user_id" = "auth"."uid"()))) OR "public"."has_role"("auth"."uid"(), 'admin'::"public"."app_role")));



CREATE POLICY "feed_post_comments: comment as yourself" ON "public"."feed_post_comments" FOR INSERT TO "authenticated" WITH CHECK (("user_id" = "auth"."uid"()));



CREATE POLICY "feed_post_comments: edit own" ON "public"."feed_post_comments" FOR UPDATE TO "authenticated" USING (("user_id" = "auth"."uid"())) WITH CHECK (("user_id" = "auth"."uid"()));



CREATE POLICY "feed_post_comments: public read" ON "public"."feed_post_comments" FOR SELECT TO "authenticated", "anon" USING (true);



ALTER TABLE "public"."feed_post_likes" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "feed_post_likes: like as yourself" ON "public"."feed_post_likes" FOR INSERT TO "authenticated" WITH CHECK (("user_id" = "auth"."uid"()));



CREATE POLICY "feed_post_likes: public read" ON "public"."feed_post_likes" FOR SELECT TO "authenticated", "anon" USING (true);



CREATE POLICY "feed_post_likes: unlike your own" ON "public"."feed_post_likes" FOR DELETE TO "authenticated" USING (("user_id" = "auth"."uid"()));



ALTER TABLE "public"."job_interests" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "job_interests: admins manage all" ON "public"."job_interests" TO "authenticated" USING ("public"."has_role"("auth"."uid"(), 'admin'::"public"."app_role")) WITH CHECK ("public"."has_role"("auth"."uid"(), 'admin'::"public"."app_role"));



CREATE POLICY "job_interests: contractor expresses interest" ON "public"."job_interests" FOR INSERT TO "authenticated" WITH CHECK (("contractor_id" = "auth"."uid"()));



CREATE POLICY "job_interests: contractor reads own" ON "public"."job_interests" FOR SELECT TO "authenticated" USING (("contractor_id" = "auth"."uid"()));



CREATE POLICY "job_interests: contractor withdraws" ON "public"."job_interests" FOR DELETE TO "authenticated" USING (("contractor_id" = "auth"."uid"()));



CREATE POLICY "job_interests: job owner reads interests on own jobs" ON "public"."job_interests" FOR SELECT TO "authenticated" USING (("job_id" IN ( SELECT "job_posts"."id"
   FROM "public"."job_posts"
  WHERE (("job_posts"."homeowner_id" = "auth"."uid"()) OR ("job_posts"."user_id" = "auth"."uid"())))));



ALTER TABLE "public"."job_posts" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "job_posts: admins manage all" ON "public"."job_posts" TO "authenticated" USING ("public"."has_role"("auth"."uid"(), 'admin'::"public"."app_role")) WITH CHECK ("public"."has_role"("auth"."uid"(), 'admin'::"public"."app_role"));



CREATE POLICY "job_posts: delete own" ON "public"."job_posts" FOR DELETE TO "authenticated" USING ((("homeowner_id" = "auth"."uid"()) OR ("user_id" = "auth"."uid"())));



CREATE POLICY "job_posts: insert own" ON "public"."job_posts" FOR INSERT TO "authenticated" WITH CHECK ((("homeowner_id" = "auth"."uid"()) AND (("user_id" IS NULL) OR ("user_id" = "auth"."uid"()))));



CREATE POLICY "job_posts: public read (contact phone is column-protected)" ON "public"."job_posts" FOR SELECT TO "authenticated", "anon" USING (true);



CREATE POLICY "job_posts: update own" ON "public"."job_posts" FOR UPDATE TO "authenticated" USING ((("homeowner_id" = "auth"."uid"()) OR ("user_id" = "auth"."uid"()))) WITH CHECK ((("homeowner_id" = "auth"."uid"()) OR ("user_id" = "auth"."uid"())));



ALTER TABLE "public"."notifications" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "notifications: delete own" ON "public"."notifications" FOR DELETE TO "authenticated" USING ((("user_id" = "auth"."uid"()) OR "public"."has_role"("auth"."uid"(), 'admin'::"public"."app_role")));



CREATE POLICY "notifications: read own" ON "public"."notifications" FOR SELECT TO "authenticated" USING ((("user_id" = "auth"."uid"()) OR "public"."has_role"("auth"."uid"(), 'admin'::"public"."app_role")));



CREATE POLICY "notifications: update own" ON "public"."notifications" FOR UPDATE TO "authenticated" USING (("user_id" = "auth"."uid"())) WITH CHECK (("user_id" = "auth"."uid"()));



ALTER TABLE "public"."profile_views" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "profile_views: owner reads" ON "public"."profile_views" FOR SELECT TO "authenticated" USING ((("target_user_id" = "auth"."uid"()) OR "public"."has_role"("auth"."uid"(), 'admin'::"public"."app_role")));



CREATE POLICY "profile_views: record a view as yourself" ON "public"."profile_views" FOR INSERT TO "authenticated", "anon" WITH CHECK ((("viewer_id" IS NULL) OR ("viewer_id" = "auth"."uid"())));



ALTER TABLE "public"."profiles" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "profiles: admins manage all" ON "public"."profiles" TO "authenticated" USING ("public"."has_role"("auth"."uid"(), 'admin'::"public"."app_role")) WITH CHECK ("public"."has_role"("auth"."uid"(), 'admin'::"public"."app_role"));



CREATE POLICY "profiles: insert own" ON "public"."profiles" FOR INSERT TO "authenticated" WITH CHECK (("id" = "auth"."uid"()));



CREATE POLICY "profiles: read own" ON "public"."profiles" FOR SELECT TO "authenticated" USING (("id" = "auth"."uid"()));



CREATE POLICY "profiles: update own" ON "public"."profiles" FOR UPDATE TO "authenticated" USING (("id" = "auth"."uid"())) WITH CHECK (("id" = "auth"."uid"()));



ALTER TABLE "public"."project_requests" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "project_requests: admins manage all" ON "public"."project_requests" TO "authenticated" USING ("public"."has_role"("auth"."uid"(), 'admin'::"public"."app_role")) WITH CHECK ("public"."has_role"("auth"."uid"(), 'admin'::"public"."app_role"));



CREATE POLICY "project_requests: homeowner creates" ON "public"."project_requests" FOR INSERT TO "authenticated" WITH CHECK (("homeowner_id" = "auth"."uid"()));



CREATE POLICY "project_requests: homeowner deletes" ON "public"."project_requests" FOR DELETE TO "authenticated" USING (("homeowner_id" = "auth"."uid"()));



CREATE POLICY "project_requests: parties read" ON "public"."project_requests" FOR SELECT TO "authenticated" USING ((("homeowner_id" = "auth"."uid"()) OR ("contractor_id" IN ( SELECT "contractor_profiles"."id"
   FROM "public"."contractor_profiles"
  WHERE ("contractor_profiles"."user_id" = "auth"."uid"()))) OR "public"."has_role"("auth"."uid"(), 'admin'::"public"."app_role")));



CREATE POLICY "project_requests: parties update" ON "public"."project_requests" FOR UPDATE TO "authenticated" USING ((("homeowner_id" = "auth"."uid"()) OR ("contractor_id" IN ( SELECT "contractor_profiles"."id"
   FROM "public"."contractor_profiles"
  WHERE ("contractor_profiles"."user_id" = "auth"."uid"()))))) WITH CHECK ((("homeowner_id" = "auth"."uid"()) OR ("contractor_id" IN ( SELECT "contractor_profiles"."id"
   FROM "public"."contractor_profiles"
  WHERE ("contractor_profiles"."user_id" = "auth"."uid"())))));



ALTER TABLE "public"."supplier_materials" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."supplier_orders" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "supplier_orders: customer creates own" ON "public"."supplier_orders" FOR INSERT TO "authenticated" WITH CHECK (("customer_id" = "auth"."uid"()));



CREATE POLICY "supplier_orders: parties read" ON "public"."supplier_orders" FOR SELECT TO "authenticated" USING ((("customer_id" = "auth"."uid"()) OR ("supplier_id" IN ( SELECT "supplier_profiles"."id"
   FROM "public"."supplier_profiles"
  WHERE ("supplier_profiles"."user_id" = "auth"."uid"()))) OR "public"."has_role"("auth"."uid"(), 'admin'::"public"."app_role")));



CREATE POLICY "supplier_orders: parties update" ON "public"."supplier_orders" FOR UPDATE TO "authenticated" USING ((("customer_id" = "auth"."uid"()) OR ("supplier_id" IN ( SELECT "supplier_profiles"."id"
   FROM "public"."supplier_profiles"
  WHERE ("supplier_profiles"."user_id" = "auth"."uid"()))))) WITH CHECK ((("customer_id" = "auth"."uid"()) OR ("supplier_id" IN ( SELECT "supplier_profiles"."id"
   FROM "public"."supplier_profiles"
  WHERE ("supplier_profiles"."user_id" = "auth"."uid"())))));



ALTER TABLE "public"."supplier_products" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."supplier_profiles" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "supplier_profiles: admins manage all" ON "public"."supplier_profiles" TO "authenticated" USING ("public"."has_role"("auth"."uid"(), 'admin'::"public"."app_role")) WITH CHECK ("public"."has_role"("auth"."uid"(), 'admin'::"public"."app_role"));



CREATE POLICY "supplier_profiles: owner deletes" ON "public"."supplier_profiles" FOR DELETE TO "authenticated" USING (("user_id" = "auth"."uid"()));



CREATE POLICY "supplier_profiles: owner inserts" ON "public"."supplier_profiles" FOR INSERT TO "authenticated" WITH CHECK (("user_id" = "auth"."uid"()));



CREATE POLICY "supplier_profiles: owner updates" ON "public"."supplier_profiles" FOR UPDATE TO "authenticated" USING (("user_id" = "auth"."uid"())) WITH CHECK (("user_id" = "auth"."uid"()));



CREATE POLICY "supplier_profiles: public read approved" ON "public"."supplier_profiles" FOR SELECT TO "authenticated", "anon" USING ((("approval_status" = 'approved'::"text") OR ("user_id" = "auth"."uid"()) OR "public"."has_role"("auth"."uid"(), 'admin'::"public"."app_role")));



ALTER TABLE "public"."supplier_requests" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "supplier_requests: admins manage all" ON "public"."supplier_requests" TO "authenticated" USING ("public"."has_role"("auth"."uid"(), 'admin'::"public"."app_role")) WITH CHECK ("public"."has_role"("auth"."uid"(), 'admin'::"public"."app_role"));



CREATE POLICY "supplier_requests: customer creates own" ON "public"."supplier_requests" FOR INSERT TO "authenticated" WITH CHECK (("customer_id" = "auth"."uid"()));



CREATE POLICY "supplier_requests: customer reads own" ON "public"."supplier_requests" FOR SELECT TO "authenticated" USING (("customer_id" = "auth"."uid"()));



CREATE POLICY "supplier_requests: supplier reads own" ON "public"."supplier_requests" FOR SELECT TO "authenticated" USING (("supplier_id" IN ( SELECT "supplier_profiles"."id"
   FROM "public"."supplier_profiles"
  WHERE ("supplier_profiles"."user_id" = "auth"."uid"()))));



CREATE POLICY "supplier_requests: supplier updates own" ON "public"."supplier_requests" FOR UPDATE TO "authenticated" USING (("supplier_id" IN ( SELECT "supplier_profiles"."id"
   FROM "public"."supplier_profiles"
  WHERE ("supplier_profiles"."user_id" = "auth"."uid"())))) WITH CHECK (("supplier_id" IN ( SELECT "supplier_profiles"."id"
   FROM "public"."supplier_profiles"
  WHERE ("supplier_profiles"."user_id" = "auth"."uid"()))));



ALTER TABLE "public"."supplier_reviews" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "supplier_reviews: admins manage all" ON "public"."supplier_reviews" TO "authenticated" USING ("public"."has_role"("auth"."uid"(), 'admin'::"public"."app_role")) WITH CHECK ("public"."has_role"("auth"."uid"(), 'admin'::"public"."app_role"));



CREATE POLICY "supplier_reviews: author deletes" ON "public"."supplier_reviews" FOR DELETE TO "authenticated" USING (("homeowner_id" = "auth"."uid"()));



CREATE POLICY "supplier_reviews: author inserts" ON "public"."supplier_reviews" FOR INSERT TO "authenticated" WITH CHECK (("homeowner_id" = "auth"."uid"()));



CREATE POLICY "supplier_reviews: author updates" ON "public"."supplier_reviews" FOR UPDATE TO "authenticated" USING (("homeowner_id" = "auth"."uid"())) WITH CHECK (("homeowner_id" = "auth"."uid"()));



CREATE POLICY "supplier_reviews: public read" ON "public"."supplier_reviews" FOR SELECT TO "authenticated", "anon" USING (true);



ALTER TABLE "public"."support_tickets" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "support_tickets: admins manage all" ON "public"."support_tickets" TO "authenticated" USING ("public"."has_role"("auth"."uid"(), 'admin'::"public"."app_role")) WITH CHECK ("public"."has_role"("auth"."uid"(), 'admin'::"public"."app_role"));



CREATE POLICY "support_tickets: create own" ON "public"."support_tickets" FOR INSERT TO "authenticated" WITH CHECK (("user_id" = "auth"."uid"()));



CREATE POLICY "support_tickets: read own" ON "public"."support_tickets" FOR SELECT TO "authenticated" USING (("user_id" = "auth"."uid"()));



CREATE POLICY "suspicious_activity: admins manage" ON "public"."suspicious_activity_log" TO "authenticated" USING ("public"."has_role"("auth"."uid"(), 'admin'::"public"."app_role")) WITH CHECK ("public"."has_role"("auth"."uid"(), 'admin'::"public"."app_role"));



CREATE POLICY "suspicious_activity: log own" ON "public"."suspicious_activity_log" FOR INSERT TO "authenticated" WITH CHECK (("user_id" = "auth"."uid"()));



ALTER TABLE "public"."suspicious_activity_log" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."trust_score_components" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "trust_scores: admins manage" ON "public"."trust_score_components" TO "authenticated" USING ("public"."has_role"("auth"."uid"(), 'admin'::"public"."app_role")) WITH CHECK ("public"."has_role"("auth"."uid"(), 'admin'::"public"."app_role"));



CREATE POLICY "trust_scores: public read" ON "public"."trust_score_components" FOR SELECT TO "authenticated", "anon" USING (true);



ALTER TABLE "public"."user_roles" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "user_roles: admins manage all" ON "public"."user_roles" TO "authenticated" USING ("public"."has_role"("auth"."uid"(), 'admin'::"public"."app_role")) WITH CHECK ("public"."has_role"("auth"."uid"(), 'admin'::"public"."app_role"));



CREATE POLICY "user_roles: insert own non-admin role" ON "public"."user_roles" FOR INSERT TO "authenticated" WITH CHECK ((("user_id" = "auth"."uid"()) AND (("role")::"text" <> 'admin'::"text")));



CREATE POLICY "user_roles: read own or admin" ON "public"."user_roles" FOR SELECT TO "authenticated" USING ((("user_id" = "auth"."uid"()) OR "public"."has_role"("auth"."uid"(), 'admin'::"public"."app_role")));



CREATE POLICY "user_roles: update own non-admin role" ON "public"."user_roles" FOR UPDATE TO "authenticated" USING ((("user_id" = "auth"."uid"()) AND (("role")::"text" <> 'admin'::"text"))) WITH CHECK ((("user_id" = "auth"."uid"()) AND (("role")::"text" <> 'admin'::"text")));



ALTER TABLE "public"."verified_phones" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "verified_phones: read own" ON "public"."verified_phones" FOR SELECT TO "authenticated" USING (("user_id" = "auth"."uid"()));



GRANT USAGE ON SCHEMA "public" TO "postgres";
GRANT USAGE ON SCHEMA "public" TO "anon";
GRANT USAGE ON SCHEMA "public" TO "authenticated";
GRANT USAGE ON SCHEMA "public" TO "service_role";



REVOKE ALL ON FUNCTION "public"."_drop_all_policies"("_schema" "text", "_table" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."_drop_all_policies"("_schema" "text", "_table" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."auth_find_accounts_by_phone"("_phone" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."auth_find_accounts_by_phone"("_phone" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."auth_otp_consume"("_phone" "text", "_code_hash" "text", "_max_attempts" integer) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."auth_otp_consume"("_phone" "text", "_code_hash" "text", "_max_attempts" integer) TO "service_role";



REVOKE ALL ON FUNCTION "public"."auth_otp_create"("_phone" "text", "_code_hash" "text", "_ttl_seconds" integer, "_ip" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."auth_otp_create"("_phone" "text", "_code_hash" "text", "_ttl_seconds" integer, "_ip" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."auth_rate_limit_hit"("_bucket" "text", "_window_seconds" integer, "_max" integer) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."auth_rate_limit_hit"("_bucket" "text", "_window_seconds" integer, "_max" integer) TO "service_role";



REVOKE ALL ON FUNCTION "public"."contractor_profiles_extract_private"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."contractor_profiles_extract_private"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."create_notification"("_target" "uuid", "_type" "text", "_title" "text", "_message" "text", "_link" "text", "_data" "jsonb") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."create_notification"("_target" "uuid", "_type" "text", "_title" "text", "_message" "text", "_link" "text", "_data" "jsonb") TO "authenticated";
GRANT ALL ON FUNCTION "public"."create_notification"("_target" "uuid", "_type" "text", "_title" "text", "_message" "text", "_link" "text", "_data" "jsonb") TO "service_role";



REVOKE ALL ON FUNCTION "public"."delete_user_account"("target_user_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."delete_user_account"("target_user_id" "uuid") TO "service_role";
GRANT ALL ON FUNCTION "public"."delete_user_account"("target_user_id" "uuid") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."feed_post_stats"("_post_ids" "text"[]) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."feed_post_stats"("_post_ids" "text"[]) TO "anon";
GRANT ALL ON FUNCTION "public"."feed_post_stats"("_post_ids" "text"[]) TO "authenticated";
GRANT ALL ON FUNCTION "public"."feed_post_stats"("_post_ids" "text"[]) TO "service_role";



REVOKE ALL ON FUNCTION "public"."get_contractor_contact"("_contractor_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."get_contractor_contact"("_contractor_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."get_contractor_contact"("_contractor_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."get_job_contact"("_job_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."get_job_contact"("_job_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."get_job_contact"("_job_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."get_job_contacts"("_job_ids" "uuid"[]) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."get_job_contacts"("_job_ids" "uuid"[]) TO "authenticated";
GRANT ALL ON FUNCTION "public"."get_job_contacts"("_job_ids" "uuid"[]) TO "service_role";



REVOKE ALL ON FUNCTION "public"."get_my_experience_client_phones"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."get_my_experience_client_phones"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."get_my_experience_client_phones"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."get_my_supplier_docs_url"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."get_my_supplier_docs_url"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."get_my_supplier_docs_url"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."guard_privileged_columns"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."guard_privileged_columns"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."handle_new_user"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."handle_new_user"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."has_role"("_user_id" "uuid", "_role" "public"."app_role") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."has_role"("_user_id" "uuid", "_role" "public"."app_role") TO "anon";
GRANT ALL ON FUNCTION "public"."has_role"("_user_id" "uuid", "_role" "public"."app_role") TO "authenticated";
GRANT ALL ON FUNCTION "public"."has_role"("_user_id" "uuid", "_role" "public"."app_role") TO "service_role";



REVOKE ALL ON FUNCTION "public"."is_admin"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."is_admin"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."is_admin"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."save_contractor_profile_direct"("p_business_name" "text", "p_category" "text", "p_bio" "text", "p_years_experience" integer, "p_pricing_min" numeric, "p_pricing_max" numeric, "p_pricing_unit" "text", "p_areas_served" "text"[], "p_avatar_url" "text", "p_banner_url" "text", "p_portfolio_images" "text"[], "p_reference_contacts" "jsonb", "p_onboarding_completed" boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."save_contractor_profile_direct"("p_business_name" "text", "p_category" "text", "p_bio" "text", "p_years_experience" integer, "p_pricing_min" numeric, "p_pricing_max" numeric, "p_pricing_unit" "text", "p_areas_served" "text"[], "p_avatar_url" "text", "p_banner_url" "text", "p_portfolio_images" "text"[], "p_reference_contacts" "jsonb", "p_onboarding_completed" boolean) TO "service_role";
GRANT ALL ON FUNCTION "public"."save_contractor_profile_direct"("p_business_name" "text", "p_category" "text", "p_bio" "text", "p_years_experience" integer, "p_pricing_min" numeric, "p_pricing_max" numeric, "p_pricing_unit" "text", "p_areas_served" "text"[], "p_avatar_url" "text", "p_banner_url" "text", "p_portfolio_images" "text"[], "p_reference_contacts" "jsonb", "p_onboarding_completed" boolean) TO "authenticated";



REVOKE ALL ON FUNCTION "public"."update_job_interested_count"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."update_job_interested_count"() TO "service_role";



GRANT ALL ON FUNCTION "public"."update_updated_at_column"() TO "anon";
GRANT ALL ON FUNCTION "public"."update_updated_at_column"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."update_updated_at_column"() TO "service_role";



GRANT ALL ON TABLE "public"."auth_otp_challenges" TO "service_role";



GRANT ALL ON TABLE "public"."auth_rate_events" TO "service_role";



GRANT ALL ON SEQUENCE "public"."auth_rate_events_id_seq" TO "anon";
GRANT ALL ON SEQUENCE "public"."auth_rate_events_id_seq" TO "authenticated";
GRANT ALL ON SEQUENCE "public"."auth_rate_events_id_seq" TO "service_role";



GRANT ALL ON TABLE "public"."contractor_kyc" TO "authenticated";
GRANT ALL ON TABLE "public"."contractor_kyc" TO "service_role";



GRANT SELECT,REFERENCES,TRIGGER,MAINTAIN ON TABLE "public"."contractor_portfolio" TO "anon";
GRANT ALL ON TABLE "public"."contractor_portfolio" TO "authenticated";
GRANT ALL ON TABLE "public"."contractor_portfolio" TO "service_role";



GRANT SELECT,REFERENCES,TRIGGER,MAINTAIN ON TABLE "public"."contractor_profiles" TO "anon";
GRANT ALL ON TABLE "public"."contractor_profiles" TO "authenticated";
GRANT ALL ON TABLE "public"."contractor_profiles" TO "service_role";



GRANT REFERENCES,TRIGGER,MAINTAIN ON TABLE "public"."contractor_project_experiences" TO "anon";
GRANT INSERT,REFERENCES,DELETE,TRIGGER,TRUNCATE,MAINTAIN,UPDATE ON TABLE "public"."contractor_project_experiences" TO "authenticated";
GRANT ALL ON TABLE "public"."contractor_project_experiences" TO "service_role";



GRANT SELECT("id") ON TABLE "public"."contractor_project_experiences" TO "anon";
GRANT SELECT("id") ON TABLE "public"."contractor_project_experiences" TO "authenticated";



GRANT SELECT("contractor_id") ON TABLE "public"."contractor_project_experiences" TO "anon";
GRANT SELECT("contractor_id") ON TABLE "public"."contractor_project_experiences" TO "authenticated";



GRANT SELECT("project_title") ON TABLE "public"."contractor_project_experiences" TO "anon";
GRANT SELECT("project_title") ON TABLE "public"."contractor_project_experiences" TO "authenticated";



GRANT SELECT("project_type") ON TABLE "public"."contractor_project_experiences" TO "anon";
GRANT SELECT("project_type") ON TABLE "public"."contractor_project_experiences" TO "authenticated";



GRANT SELECT("description") ON TABLE "public"."contractor_project_experiences" TO "anon";
GRANT SELECT("description") ON TABLE "public"."contractor_project_experiences" TO "authenticated";



GRANT SELECT("start_month") ON TABLE "public"."contractor_project_experiences" TO "anon";
GRANT SELECT("start_month") ON TABLE "public"."contractor_project_experiences" TO "authenticated";



GRANT SELECT("start_year") ON TABLE "public"."contractor_project_experiences" TO "anon";
GRANT SELECT("start_year") ON TABLE "public"."contractor_project_experiences" TO "authenticated";



GRANT SELECT("end_month") ON TABLE "public"."contractor_project_experiences" TO "anon";
GRANT SELECT("end_month") ON TABLE "public"."contractor_project_experiences" TO "authenticated";



GRANT SELECT("end_year") ON TABLE "public"."contractor_project_experiences" TO "anon";
GRANT SELECT("end_year") ON TABLE "public"."contractor_project_experiences" TO "authenticated";



GRANT SELECT("is_ongoing") ON TABLE "public"."contractor_project_experiences" TO "anon";
GRANT SELECT("is_ongoing") ON TABLE "public"."contractor_project_experiences" TO "authenticated";



GRANT SELECT("client_name") ON TABLE "public"."contractor_project_experiences" TO "anon";
GRANT SELECT("client_name") ON TABLE "public"."contractor_project_experiences" TO "authenticated";



GRANT SELECT("project_location") ON TABLE "public"."contractor_project_experiences" TO "anon";
GRANT SELECT("project_location") ON TABLE "public"."contractor_project_experiences" TO "authenticated";



GRANT SELECT("project_budget") ON TABLE "public"."contractor_project_experiences" TO "anon";
GRANT SELECT("project_budget") ON TABLE "public"."contractor_project_experiences" TO "authenticated";



GRANT SELECT("project_images") ON TABLE "public"."contractor_project_experiences" TO "anon";
GRANT SELECT("project_images") ON TABLE "public"."contractor_project_experiences" TO "authenticated";



GRANT SELECT("created_at") ON TABLE "public"."contractor_project_experiences" TO "anon";
GRANT SELECT("created_at") ON TABLE "public"."contractor_project_experiences" TO "authenticated";



GRANT SELECT("updated_at") ON TABLE "public"."contractor_project_experiences" TO "anon";
GRANT SELECT("updated_at") ON TABLE "public"."contractor_project_experiences" TO "authenticated";



GRANT SELECT,REFERENCES,TRIGGER,MAINTAIN ON TABLE "public"."contractor_reviews" TO "anon";
GRANT ALL ON TABLE "public"."contractor_reviews" TO "authenticated";
GRANT ALL ON TABLE "public"."contractor_reviews" TO "service_role";



GRANT ALL ON TABLE "public"."feed_post_comments" TO "authenticated";
GRANT ALL ON TABLE "public"."feed_post_comments" TO "service_role";
GRANT SELECT ON TABLE "public"."feed_post_comments" TO "anon";



GRANT ALL ON TABLE "public"."feed_post_likes" TO "authenticated";
GRANT ALL ON TABLE "public"."feed_post_likes" TO "service_role";
GRANT SELECT ON TABLE "public"."feed_post_likes" TO "anon";



GRANT ALL ON TABLE "public"."job_interests" TO "authenticated";
GRANT ALL ON TABLE "public"."job_interests" TO "service_role";
GRANT ALL ON TABLE "public"."job_interests" TO PUBLIC;



GRANT REFERENCES,TRIGGER,MAINTAIN ON TABLE "public"."job_posts" TO "anon";
GRANT INSERT,REFERENCES,DELETE,TRIGGER,TRUNCATE,MAINTAIN,UPDATE ON TABLE "public"."job_posts" TO "authenticated";
GRANT ALL ON TABLE "public"."job_posts" TO "service_role";



GRANT SELECT("id") ON TABLE "public"."job_posts" TO "anon";
GRANT SELECT("id") ON TABLE "public"."job_posts" TO "authenticated";



GRANT SELECT("homeowner_id") ON TABLE "public"."job_posts" TO "anon";
GRANT SELECT("homeowner_id") ON TABLE "public"."job_posts" TO "authenticated";



GRANT SELECT("homeowner_name") ON TABLE "public"."job_posts" TO "anon";
GRANT SELECT("homeowner_name") ON TABLE "public"."job_posts" TO "authenticated";



GRANT SELECT("title") ON TABLE "public"."job_posts" TO "anon";
GRANT SELECT("title") ON TABLE "public"."job_posts" TO "authenticated";



GRANT SELECT("description") ON TABLE "public"."job_posts" TO "anon";
GRANT SELECT("description") ON TABLE "public"."job_posts" TO "authenticated";



GRANT SELECT("trade_needed") ON TABLE "public"."job_posts" TO "anon";
GRANT SELECT("trade_needed") ON TABLE "public"."job_posts" TO "authenticated";



GRANT SELECT("city") ON TABLE "public"."job_posts" TO "anon";
GRANT SELECT("city") ON TABLE "public"."job_posts" TO "authenticated";



GRANT SELECT("budget_range") ON TABLE "public"."job_posts" TO "anon";
GRANT SELECT("budget_range") ON TABLE "public"."job_posts" TO "authenticated";



GRANT SELECT("urgency") ON TABLE "public"."job_posts" TO "anon";
GRANT SELECT("urgency") ON TABLE "public"."job_posts" TO "authenticated";



GRANT SELECT("post_type") ON TABLE "public"."job_posts" TO "anon";
GRANT SELECT("post_type") ON TABLE "public"."job_posts" TO "authenticated";



GRANT SELECT("visibility") ON TABLE "public"."job_posts" TO "anon";
GRANT SELECT("visibility") ON TABLE "public"."job_posts" TO "authenticated";



GRANT SELECT("status") ON TABLE "public"."job_posts" TO "anon";
GRANT SELECT("status") ON TABLE "public"."job_posts" TO "authenticated";



GRANT SELECT("interested_count") ON TABLE "public"."job_posts" TO "anon";
GRANT SELECT("interested_count") ON TABLE "public"."job_posts" TO "authenticated";



GRANT SELECT("created_at") ON TABLE "public"."job_posts" TO "anon";
GRANT SELECT("created_at") ON TABLE "public"."job_posts" TO "authenticated";



GRANT SELECT("updated_at") ON TABLE "public"."job_posts" TO "anon";
GRANT SELECT("updated_at") ON TABLE "public"."job_posts" TO "authenticated";



GRANT SELECT("user_id") ON TABLE "public"."job_posts" TO "anon";
GRANT SELECT("user_id") ON TABLE "public"."job_posts" TO "authenticated";



GRANT SELECT,REFERENCES,DELETE,TRIGGER,TRUNCATE,MAINTAIN,UPDATE ON TABLE "public"."notifications" TO "authenticated";
GRANT ALL ON TABLE "public"."notifications" TO "service_role";



GRANT SELECT,INSERT,REFERENCES,TRIGGER,MAINTAIN ON TABLE "public"."profile_views" TO "anon";
GRANT SELECT,INSERT,REFERENCES,TRIGGER,MAINTAIN ON TABLE "public"."profile_views" TO "authenticated";
GRANT ALL ON TABLE "public"."profile_views" TO "service_role";



GRANT ALL ON TABLE "public"."profiles" TO "authenticated";
GRANT ALL ON TABLE "public"."profiles" TO "service_role";



GRANT ALL ON TABLE "public"."project_requests" TO "authenticated";
GRANT ALL ON TABLE "public"."project_requests" TO "service_role";



GRANT ALL ON TABLE "public"."public_contractor_project_experiences" TO "anon";
GRANT ALL ON TABLE "public"."public_contractor_project_experiences" TO "authenticated";
GRANT ALL ON TABLE "public"."public_contractor_project_experiences" TO "service_role";



GRANT ALL ON TABLE "public"."public_profiles" TO "service_role";
GRANT SELECT ON TABLE "public"."public_profiles" TO "anon";
GRANT SELECT ON TABLE "public"."public_profiles" TO "authenticated";



GRANT SELECT,REFERENCES,TRIGGER,MAINTAIN ON TABLE "public"."supplier_materials" TO "anon";
GRANT ALL ON TABLE "public"."supplier_materials" TO "authenticated";
GRANT ALL ON TABLE "public"."supplier_materials" TO "service_role";



GRANT ALL ON TABLE "public"."supplier_orders" TO "authenticated";
GRANT ALL ON TABLE "public"."supplier_orders" TO "service_role";



GRANT SELECT,REFERENCES,TRIGGER,MAINTAIN ON TABLE "public"."supplier_products" TO "anon";
GRANT ALL ON TABLE "public"."supplier_products" TO "authenticated";
GRANT ALL ON TABLE "public"."supplier_products" TO "service_role";



GRANT REFERENCES,TRIGGER,MAINTAIN ON TABLE "public"."supplier_profiles" TO "anon";
GRANT INSERT,REFERENCES,DELETE,TRIGGER,TRUNCATE,MAINTAIN,UPDATE ON TABLE "public"."supplier_profiles" TO "authenticated";
GRANT ALL ON TABLE "public"."supplier_profiles" TO "service_role";



GRANT SELECT("id") ON TABLE "public"."supplier_profiles" TO "anon";
GRANT SELECT("id") ON TABLE "public"."supplier_profiles" TO "authenticated";



GRANT SELECT("user_id") ON TABLE "public"."supplier_profiles" TO "anon";
GRANT SELECT("user_id") ON TABLE "public"."supplier_profiles" TO "authenticated";



GRANT SELECT("business_name") ON TABLE "public"."supplier_profiles" TO "anon";
GRANT SELECT("business_name") ON TABLE "public"."supplier_profiles" TO "authenticated";



GRANT SELECT("approval_status") ON TABLE "public"."supplier_profiles" TO "anon";
GRANT SELECT("approval_status") ON TABLE "public"."supplier_profiles" TO "authenticated";



GRANT SELECT("phone") ON TABLE "public"."supplier_profiles" TO "anon";
GRANT SELECT("phone") ON TABLE "public"."supplier_profiles" TO "authenticated";



GRANT SELECT("location") ON TABLE "public"."supplier_profiles" TO "anon";
GRANT SELECT("location") ON TABLE "public"."supplier_profiles" TO "authenticated";



GRANT SELECT("is_verified") ON TABLE "public"."supplier_profiles" TO "anon";
GRANT SELECT("is_verified") ON TABLE "public"."supplier_profiles" TO "authenticated";



GRANT SELECT("created_at") ON TABLE "public"."supplier_profiles" TO "anon";
GRANT SELECT("created_at") ON TABLE "public"."supplier_profiles" TO "authenticated";



GRANT SELECT("updated_at") ON TABLE "public"."supplier_profiles" TO "anon";
GRANT SELECT("updated_at") ON TABLE "public"."supplier_profiles" TO "authenticated";



GRANT SELECT("portfolio_images") ON TABLE "public"."supplier_profiles" TO "anon";
GRANT SELECT("portfolio_images") ON TABLE "public"."supplier_profiles" TO "authenticated";



GRANT SELECT("logo_url") ON TABLE "public"."supplier_profiles" TO "anon";
GRANT SELECT("logo_url") ON TABLE "public"."supplier_profiles" TO "authenticated";



GRANT SELECT("display_photo_url") ON TABLE "public"."supplier_profiles" TO "anon";
GRANT SELECT("display_photo_url") ON TABLE "public"."supplier_profiles" TO "authenticated";



GRANT SELECT("delivery_time") ON TABLE "public"."supplier_profiles" TO "anon";
GRANT SELECT("delivery_time") ON TABLE "public"."supplier_profiles" TO "authenticated";



GRANT SELECT("business_photo_url") ON TABLE "public"."supplier_profiles" TO "anon";
GRANT SELECT("business_photo_url") ON TABLE "public"."supplier_profiles" TO "authenticated";



GRANT SELECT("onboarding_completed") ON TABLE "public"."supplier_profiles" TO "anon";
GRANT SELECT("onboarding_completed") ON TABLE "public"."supplier_profiles" TO "authenticated";



GRANT SELECT("bio") ON TABLE "public"."supplier_profiles" TO "anon";
GRANT SELECT("bio") ON TABLE "public"."supplier_profiles" TO "authenticated";



GRANT SELECT("areas_served") ON TABLE "public"."supplier_profiles" TO "anon";
GRANT SELECT("areas_served") ON TABLE "public"."supplier_profiles" TO "authenticated";



GRANT ALL ON TABLE "public"."supplier_requests" TO "authenticated";
GRANT ALL ON TABLE "public"."supplier_requests" TO "service_role";



GRANT SELECT,REFERENCES,TRIGGER,MAINTAIN ON TABLE "public"."supplier_reviews" TO "anon";
GRANT ALL ON TABLE "public"."supplier_reviews" TO "authenticated";
GRANT ALL ON TABLE "public"."supplier_reviews" TO "service_role";



GRANT ALL ON TABLE "public"."support_tickets" TO "authenticated";
GRANT ALL ON TABLE "public"."support_tickets" TO "service_role";



GRANT ALL ON TABLE "public"."suspicious_activity_log" TO "authenticated";
GRANT ALL ON TABLE "public"."suspicious_activity_log" TO "service_role";



GRANT SELECT,REFERENCES,TRIGGER,MAINTAIN ON TABLE "public"."trust_score_components" TO "anon";
GRANT ALL ON TABLE "public"."trust_score_components" TO "authenticated";
GRANT ALL ON TABLE "public"."trust_score_components" TO "service_role";



GRANT ALL ON TABLE "public"."user_roles" TO "authenticated";
GRANT ALL ON TABLE "public"."user_roles" TO "service_role";



GRANT ALL ON TABLE "public"."verified_phones" TO "service_role";
GRANT SELECT ON TABLE "public"."verified_phones" TO "authenticated";



ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "service_role";






ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "service_role";






ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "service_role";









-- =============================================================================
-- Objects outside the public schema (not included in the public-schema dump)
-- =============================================================================

-- Signup trigger (function public.handle_new_user is defined above)
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Defense in depth: RLS does not apply to TRUNCATE / TRIGGER privileges.
REVOKE TRUNCATE, TRIGGER ON ALL TABLES IN SCHEMA public FROM anon, authenticated;

-- Defaults for objects created by FUTURE migrations:
--   tables: usable by clients but always protected by RLS (enable it in every migration!),
--           no TRUNCATE/TRIGGER;
--   functions: NOT executable by clients until a migration grants EXECUTE explicitly.
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE, REFERENCES ON TABLES TO anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON TABLES TO service_role;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO service_role;

-- Storage buckets
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'contractor-uploads', 'contractor-uploads', true, 52428800,
  ARRAY[
    'image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif', 'image/heic', 'image/heif',
    'video/mp4', 'video/quicktime', 'video/webm', 'video/3gpp',
    'application/pdf',
    'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  ]
)
ON CONFLICT (id) DO UPDATE SET public = EXCLUDED.public, file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('kyc-docs', 'kyc-docs', false, 10485760, ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'application/pdf'])
ON CONFLICT (id) DO UPDATE SET public = false, file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Storage policies
CREATE POLICY "contractor-uploads: list own folder" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'contractor-uploads' AND ((storage.foldername(name))[1] = auth.uid()::text OR owner_id = auth.uid()::text));
CREATE POLICY "contractor-uploads: upload into own folder" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'contractor-uploads' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY "contractor-uploads: update own files" ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'contractor-uploads' AND ((storage.foldername(name))[1] = auth.uid()::text OR owner_id = auth.uid()::text))
  WITH CHECK (bucket_id = 'contractor-uploads' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY "contractor-uploads: delete own files" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'contractor-uploads' AND ((storage.foldername(name))[1] = auth.uid()::text OR owner_id = auth.uid()::text));
CREATE POLICY "contractor-uploads: admins manage" ON storage.objects FOR ALL TO authenticated
  USING (bucket_id = 'contractor-uploads' AND public.has_role(auth.uid(), 'admin'))
  WITH CHECK (bucket_id = 'contractor-uploads' AND public.has_role(auth.uid(), 'admin'));
CREATE POLICY "kyc-docs: owner reads own" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'kyc-docs' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY "kyc-docs: owner uploads own" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'kyc-docs' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY "kyc-docs: owner deletes own" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'kyc-docs' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY "kyc-docs: admins read" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'kyc-docs' AND public.has_role(auth.uid(), 'admin'));
