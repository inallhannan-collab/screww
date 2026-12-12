-- =============================================================================
-- PHASE 2 — server-side OTP, password reset and phone login
-- =============================================================================
-- The browser never reads or writes OTPs. Netlify functions (service_role) are
-- the only callers of everything in this file.
--
--   auth_otp_challenges   hashed OTPs (HMAC-SHA256 with a server secret), 10-min TTL,
--                         attempt counter, single use
--   auth_rate_events      counters for per-phone / per-IP rate limits
--   auth_otp_create()     store a new challenge (invalidates older ones for that phone)
--   auth_otp_consume()    verify + consume atomically, max N attempts
--   auth_rate_limit_hit() sliding-window limiter
--   auth_find_accounts_by_phone()  phone -> auth user(s), replaces public profiles reads
--
-- Drops the old client-callable OTP/reset SQL functions and the plaintext
-- otp_verifications table.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.auth_otp_challenges (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  phone       text NOT NULL,
  code_hash   text NOT NULL,
  attempts    integer NOT NULL DEFAULT 0,
  expires_at  timestamptz NOT NULL,
  consumed_at timestamptz,
  created_at  timestamptz NOT NULL DEFAULT now(),
  ip          text
);
CREATE INDEX IF NOT EXISTS auth_otp_challenges_phone_idx ON public.auth_otp_challenges (phone, created_at DESC);

CREATE TABLE IF NOT EXISTS public.auth_rate_events (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  bucket     text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS auth_rate_events_bucket_idx ON public.auth_rate_events (bucket, created_at DESC);

ALTER TABLE public.auth_otp_challenges ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.auth_rate_events    ENABLE ROW LEVEL SECURITY;
-- No policies: invisible to anon/authenticated. service_role bypasses RLS.
REVOKE ALL ON TABLE public.auth_otp_challenges FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.auth_rate_events    FROM PUBLIC, anon, authenticated;
GRANT  ALL ON TABLE public.auth_otp_challenges TO service_role;
GRANT  ALL ON TABLE public.auth_rate_events    TO service_role;

-- ---------------------------------------------------------------------------
-- auth_rate_limit_hit: returns true (and records the hit) if under the limit
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.auth_rate_limit_hit(_bucket text, _window_seconds integer, _max integer)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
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

-- ---------------------------------------------------------------------------
-- auth_otp_create: store a hashed OTP, invalidate older open challenges
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.auth_otp_create(_phone text, _code_hash text, _ttl_seconds integer, _ip text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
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

-- ---------------------------------------------------------------------------
-- auth_otp_consume: 'ok' | 'invalid' | 'expired' | 'locked'
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.auth_otp_consume(_phone text, _code_hash text, _max_attempts integer DEFAULT 5)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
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

-- ---------------------------------------------------------------------------
-- verified_phones: phones proven by OTP (server-written only).
-- profiles.phone and contractor additional_phones are free-text contact fields
-- that users can edit, so they must not by themselves decide which account a
-- phone logs into (otherwise anyone could put a stranger's number on their
-- profile and capture that stranger's OTP sign-up).
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.verified_phones (
  user_id     uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  phone       text NOT NULL,
  kind        text NOT NULL CHECK (kind IN ('primary', 'additional')),
  verified_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, phone, kind)
);
CREATE INDEX IF NOT EXISTS verified_phones_phone_idx ON public.verified_phones (phone);
ALTER TABLE public.verified_phones ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.verified_phones FROM PUBLIC, anon, authenticated;
GRANT  ALL ON TABLE public.verified_phones TO service_role;
DROP POLICY IF EXISTS "verified_phones: read own" ON public.verified_phones;
CREATE POLICY "verified_phones: read own" ON public.verified_phones
  FOR SELECT TO authenticated USING (user_id = auth.uid());
GRANT SELECT ON TABLE public.verified_phones TO authenticated;

-- Backfill: phones existing accounts already log in with (the old flow treated
-- profile and additional phones as verified). New entries only come from OTP.
INSERT INTO public.verified_phones (user_id, phone, kind)
SELECT p.id, right(regexp_replace(p.phone, '\D', '', 'g'), 10), 'primary'
FROM public.profiles p
JOIN auth.users u ON u.id = p.id
WHERE right(regexp_replace(COALESCE(p.phone, ''), '\D', '', 'g'), 10) ~ '^[6-9][0-9]{9}$'
ON CONFLICT DO NOTHING;

INSERT INTO public.verified_phones (user_id, phone, kind)
SELECT cp.user_id, ph.value, 'additional'
FROM public.contractor_profiles cp
JOIN auth.users u ON u.id = cp.user_id
CROSS JOIN LATERAL jsonb_array_elements_text(
  CASE WHEN jsonb_typeof(cp.reference_contacts) = 'object'
        AND jsonb_typeof(cp.reference_contacts -> 'additional_phones') = 'array'
       THEN cp.reference_contacts -> 'additional_phones' ELSE '[]'::jsonb END
) AS ph(value)
WHERE ph.value ~ '^[6-9][0-9]{9}$'
ON CONFLICT DO NOTHING;

-- ---------------------------------------------------------------------------
-- auth_find_accounts_by_phone: auth user(s) a 10-digit phone signs in to.
-- match: 'synthetic_email' (<phone>@screww.in) > 'profile_phone' > 'additional_phone'
-- A profile/additional phone only counts if it was verified AND is still on the profile.
-- ---------------------------------------------------------------------------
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
    SELECT cp.user_id, 3, 'additional_phone'
    FROM public.verified_phones v
    JOIN public.contractor_profiles cp ON cp.user_id = v.user_id
    WHERE v.phone = _phone AND v.kind = 'additional'
      AND jsonb_typeof(cp.reference_contacts) = 'object'
      AND jsonb_typeof(cp.reference_contacts -> 'additional_phones') = 'array'
      AND (cp.reference_contacts -> 'additional_phones') ? _phone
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

-- service_role only
REVOKE ALL ON FUNCTION public.auth_rate_limit_hit(text, integer, integer)   FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.auth_otp_create(text, text, integer, text)     FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.auth_otp_consume(text, text, integer)          FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.auth_find_accounts_by_phone(text)              FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.auth_rate_limit_hit(text, integer, integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.auth_otp_create(text, text, integer, text)   TO service_role;
GRANT EXECUTE ON FUNCTION public.auth_otp_consume(text, text, integer)        TO service_role;
GRANT EXECUTE ON FUNCTION public.auth_find_accounts_by_phone(text)            TO service_role;

-- ---------------------------------------------------------------------------
-- Remove the old client-side OTP / password-reset machinery
-- ---------------------------------------------------------------------------
DO $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT p.oid::regprocedure AS sig
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname IN ('reset_user_password_by_identifier', 'record_otp_verification', 'verify_otp_code')
  LOOP
    EXECUTE format('DROP FUNCTION IF EXISTS %s CASCADE', r.sig);
  END LOOP;
END $$;

-- Plaintext OTPs, short-lived, nothing reads this table any more.
DROP TABLE IF EXISTS public.otp_verifications;
