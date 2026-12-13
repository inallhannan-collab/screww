-- =============================================================================
-- Phone-only sign-in: Supabase Auth's phone provider (SMS code + password). Supabase Auth creates and
-- checks the codes; the Send SMS hook (supabase/functions/send-sms) delivers them through Fast2SMS.
-- Email and Google sign-in are switched off in the dashboard; the custom phone-login Edge Function and
-- its lookup function are removed. Idempotent: safe to run more than once.
-- =============================================================================

-- 1. Keep profiles.phone equal to the account's Auth phone ----------------------------------------
-- Supabase stores numbers as E.164 digits without "+" ("919876543210"); profiles keep 10 digits.
CREATE OR REPLACE FUNCTION public.handle_user_phone_change()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NEW.phone IS DISTINCT FROM OLD.phone AND COALESCE(NEW.phone, '') ~ '^91[6-9][0-9]{9}$' THEN
    UPDATE public.profiles SET phone = right(NEW.phone, 10), updated_at = now() WHERE id = NEW.id;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.handle_user_phone_change() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS on_auth_user_phone_changed ON auth.users;
CREATE TRIGGER on_auth_user_phone_changed
  AFTER UPDATE OF phone ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_user_phone_change();

-- 2. Existing accounts: give every phone that was proven by SMS in the past to its account ----------
-- Sources are verified only: the old sign-up's "<phone>@screww.in" address, then public.verified_phones.
-- profiles.phone is user-editable and never used here. A number already used by another account is
-- skipped (auth.users.phone is unique); such accounts are listed by the check query in
-- docs/hardening/PHONE_AUTH.md.
WITH candidates AS (
  SELECT u.id, '91' || split_part(lower(u.email), '@', 1) AS phone, 1 AS rank, u.created_at
  FROM auth.users u
  WHERE lower(u.email) ~ '^[6-9][0-9]{9}@screww\.in$'
    AND COALESCE(u.phone, '') = ''
  UNION ALL
  SELECT v.user_id, '91' || v.phone, CASE v.kind WHEN 'primary' THEN 2 ELSE 3 END, u.created_at
  FROM public.verified_phones v
  JOIN auth.users u ON u.id = v.user_id
  WHERE v.phone ~ '^[6-9][0-9]{9}$'
    AND COALESCE(u.phone, '') = ''
),
one_per_user AS (
  SELECT DISTINCT ON (id) id, phone, created_at FROM candidates ORDER BY id, rank
),
one_per_phone AS (
  -- If two accounts claim one number, the older account keeps it.
  SELECT DISTINCT ON (phone) id, phone FROM one_per_user ORDER BY phone, created_at
)
UPDATE auth.users u
SET phone = p.phone,
    phone_confirmed_at = COALESCE(u.phone_confirmed_at, now()),
    updated_at = now()
FROM one_per_phone p
WHERE u.id = p.id
  AND NOT EXISTS (SELECT 1 FROM auth.users o WHERE o.phone = p.phone AND o.id <> p.id);

-- 3. New accounts: the profile takes the number from the Auth phone ------------------------------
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
  v_phone text := CASE
    WHEN COALESCE(NEW.phone, '') ~ '^91[6-9][0-9]{9}$' THEN right(NEW.phone, 10)
    ELSE left(regexp_replace(COALESCE(meta->>'phone', ''), '[^0-9+]', '', 'g'), 15)
  END;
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

-- 4. The phone-login Edge Function is gone; so is its server-only lookup ---------------------------
DROP FUNCTION IF EXISTS public.auth_find_accounts_by_phone(text);
