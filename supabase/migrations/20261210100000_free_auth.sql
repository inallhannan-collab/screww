-- =============================================================================
-- Phase 2 (v2): free authentication. Supabase Auth only (email + password, email OTP, Google).
-- SMS OTP (Fast2SMS, paid) is removed. Idempotent: safe to run more than once, on a database built
-- from the baseline or on production upgraded with supabase/deploy/2026-12-security-hardening/.
-- =============================================================================

-- 1. Remove every custom OTP mechanism (old client-side ones and the server-side SMS one) ---------
DROP FUNCTION IF EXISTS public.auth_otp_create(text, text, integer, text);
DROP FUNCTION IF EXISTS public.auth_otp_consume(text, text, integer);
DROP TABLE IF EXISTS public.auth_otp_challenges;

-- Legacy objects (already dropped by deploy step 1; repeated here so no environment keeps them).
DROP FUNCTION IF EXISTS public.purge_test_launch_data();
DROP FUNCTION IF EXISTS public.reset_user_password_by_identifier(text, text);
DROP FUNCTION IF EXISTS public.reset_user_password_by_identifier(text, text, text);
DROP FUNCTION IF EXISTS public.record_otp_verification(text, text);
DROP FUNCTION IF EXISTS public.verify_otp_code(text, text);
DROP TABLE IF EXISTS public.otp_verifications;

-- 2. Phones proven by SMS in the past stay usable for phone + password sign-in ----------------------
-- Legacy accounts were created as <10-digit phone>@screww.in after an SMS check. Record those phones
-- in verified_phones so sign-in by phone keeps working after the user moves to a real email.
INSERT INTO public.verified_phones (user_id, phone, kind, verified_at)
SELECT u.id, split_part(lower(u.email), '@', 1), 'primary', COALESCE(u.created_at, now())
FROM auth.users u
WHERE lower(u.email) ~ '^[6-9][0-9]{9}@screww\.in$'
ON CONFLICT (user_id, phone, kind) DO NOTHING;

-- Owners may unlink a login phone (e.g. a lost SIM). Only the server ever inserts rows.
DROP POLICY IF EXISTS "verified_phones: delete own" ON public.verified_phones;
CREATE POLICY "verified_phones: delete own" ON public.verified_phones
  FOR DELETE TO authenticated USING (user_id = auth.uid());
REVOKE ALL ON public.verified_phones FROM anon, authenticated;
GRANT SELECT, DELETE ON public.verified_phones TO authenticated;

-- 3. Phone -> account lookup uses only server-verified data ---------------------------------------
-- profiles.phone is now an unverified, user-editable field and must never decide who can log in.
CREATE OR REPLACE FUNCTION public.auth_find_accounts_by_phone(_phone text)
RETURNS TABLE (user_id uuid, email text, match text)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  WITH hits AS (
    SELECT u.id AS user_id, 1 AS rank, 'synthetic_email'::text AS match
    FROM auth.users u
    WHERE lower(u.email) = _phone || '@screww.in'
    UNION ALL
    SELECT v.user_id, 2, 'verified_phone'::text
    FROM public.verified_phones v
    WHERE v.phone = _phone
  ),
  best AS (
    SELECT DISTINCT ON (h.user_id) h.user_id, h.rank, h.match
    FROM hits h
    ORDER BY h.user_id, h.rank
  )
  SELECT b.user_id, u.email::text, b.match
  FROM best b
  JOIN auth.users u ON u.id = b.user_id
  WHERE u.deleted_at IS NULL
    AND (u.banned_until IS NULL OR u.banned_until < now())
  ORDER BY b.rank, u.created_at
  LIMIT 5
$$;
REVOKE ALL ON FUNCTION public.auth_find_accounts_by_phone(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.auth_find_accounts_by_phone(text) TO service_role;

-- 4. Rate limiter (used by the phone-login Edge Function): housekeeping no longer touches OTP rows ---
CREATE OR REPLACE FUNCTION public.auth_rate_limit_hit(_bucket text, _window_seconds integer, _max integer)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE n integer;
BEGIN
  IF _bucket IS NULL OR length(_bucket) > 200 OR _window_seconds NOT BETWEEN 1 AND 86400 OR _max < 1 THEN
    RAISE EXCEPTION 'invalid rate limit arguments' USING ERRCODE = '22023';
  END IF;
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(_bucket));
  SELECT count(*) INTO n
  FROM public.auth_rate_events
  WHERE bucket = _bucket AND created_at > now() - make_interval(secs => _window_seconds);
  IF n >= _max THEN
    RETURN false;
  END IF;
  INSERT INTO public.auth_rate_events (bucket) VALUES (_bucket);
  IF random() < 0.02 THEN
    DELETE FROM public.auth_rate_events WHERE created_at < now() - interval '2 days';
  END IF;
  RETURN true;
END;
$$;
REVOKE ALL ON FUNCTION public.auth_rate_limit_hit(text, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.auth_rate_limit_hit(text, integer, integer) TO service_role;
REVOKE ALL ON public.auth_rate_events FROM anon, authenticated;
REVOKE ALL ON SEQUENCE public.auth_rate_events_id_seq FROM anon, authenticated;

-- 5. Keep profiles.email in step with the auth email (legacy users moving to a real address) -------
CREATE OR REPLACE FUNCTION public.handle_user_email_change()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NEW.email IS DISTINCT FROM OLD.email THEN
    UPDATE public.profiles SET email = COALESCE(NEW.email, ''), updated_at = now() WHERE id = NEW.id;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.handle_user_email_change() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS on_auth_user_email_changed ON auth.users;
CREATE TRIGGER on_auth_user_email_changed
  AFTER UPDATE OF email ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_user_email_change();

-- 6. New-user trigger: Google sign-ups carry `name` / `avatar_url`; phone is stored unverified ------
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  meta jsonb := COALESCE(NEW.raw_user_meta_data, '{}'::jsonb);
  requested text := lower(COALESCE(meta->>'role', ''));
  target_role text;
  v_name text := left(btrim(COALESCE(NULLIF(meta->>'full_name', ''), NULLIF(meta->>'name', ''), '')), 120);
  v_phone text := left(regexp_replace(COALESCE(meta->>'phone', ''), '[^0-9+]', '', 'g'), 15);
  v_avatar text := COALESCE(NULLIF(meta->>'avatar_url', ''), NULLIF(meta->>'picture', ''), '');
  v_category public.contractor_category;
  v_years integer := 0;
BEGIN
  -- Never trust a requested role beyond the self-service ones. 'admin' is impossible here.
  target_role := CASE WHEN requested IN ('contractor', 'supplier') THEN requested ELSE 'homeowner' END;
  IF v_avatar !~ '^https://' THEN
    v_avatar := '';
  END IF;

  INSERT INTO public.profiles (id, email, full_name, phone, avatar_url)
  VALUES (NEW.id, COALESCE(NEW.email, ''), v_name, v_phone, left(v_avatar, 500))
  ON CONFLICT (id) DO UPDATE SET
    email = EXCLUDED.email,
    full_name = CASE WHEN EXCLUDED.full_name <> '' THEN EXCLUDED.full_name ELSE public.profiles.full_name END,
    phone = CASE WHEN EXCLUDED.phone <> '' THEN EXCLUDED.phone ELSE public.profiles.phone END,
    avatar_url = CASE WHEN COALESCE(public.profiles.avatar_url, '') = '' THEN EXCLUDED.avatar_url ELSE public.profiles.avatar_url END;

  BEGIN
    INSERT INTO public.user_roles (user_id, role)
    VALUES (NEW.id, target_role::public.app_role)
    ON CONFLICT (user_id, role) DO NOTHING;
  EXCEPTION WHEN invalid_text_representation THEN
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
      v_years := LEAST(GREATEST(COALESCE(NULLIF(meta->>'years_experience', '')::integer, 0), 0), 80);
    EXCEPTION WHEN invalid_text_representation THEN
      v_years := 0;
    END;

    INSERT INTO public.contractor_profiles (user_id, business_name, category, years_experience, onboarding_completed)
    VALUES (
      NEW.id,
      left(COALESCE(NULLIF(meta->>'business_name', ''), NULLIF(v_name, ''), ''), 160),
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
