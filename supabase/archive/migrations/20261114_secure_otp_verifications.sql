-- Migration: Secure OTP Verifications Table & Prevent Client-Side OTP Leaks
-- Date: 2026-11-14

-- 1. DROP the insecure public SELECT policy that allowed anonymous clients to read all active OTPs
DROP POLICY IF EXISTS "Allow anon read their own pending otp verification" ON public.otp_verifications;

-- 2. Ensure RLS is strictly enforced
ALTER TABLE public.otp_verifications ENABLE ROW LEVEL SECURITY;

-- 3. Service role full access for backend edge functions & administrative tasks
DROP POLICY IF EXISTS "Service role full access on otp_verifications" ON public.otp_verifications;
CREATE POLICY "Service role full access on otp_verifications"
  ON public.otp_verifications FOR ALL
  TO service_role USING (true) WITH CHECK (true);

-- 4. Secure verify_otp_code function (SECURITY DEFINER)
-- Compares entered OTP against stored active OTP on the database server.
-- Returns strictly a BOOLEAN. Never leaks or exposes the OTP to the client.
CREATE OR REPLACE FUNCTION public.verify_otp_code(
  _identifier TEXT,
  _entered_otp TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
  _clean_ident TEXT;
  _clean_phone TEXT;
  _match_id UUID;
BEGIN
  IF _identifier IS NULL OR _entered_otp IS NULL OR TRIM(_entered_otp) = '' THEN
    RETURN FALSE;
  END IF;

  _clean_ident := TRIM(_identifier);
  _clean_phone := right(regexp_replace(_clean_ident, '\D', '', 'g'), 10);

  SELECT id INTO _match_id
  FROM public.otp_verifications
  WHERE (
    LOWER(COALESCE(email, '')) = LOWER(_clean_ident)
    OR identifier = _clean_ident
    OR phone = _clean_phone
    OR identifier = _clean_phone
    OR identifier = (_clean_phone || '@phone.screww.in')
    OR email = (_clean_phone || '@phone.screww.in')
  )
  AND otp = TRIM(_entered_otp)
  AND expires_at > now()
  ORDER BY created_at DESC
  LIMIT 1;

  IF _match_id IS NOT NULL THEN
    UPDATE public.otp_verifications
    SET verified = TRUE
    WHERE id = _match_id;
    RETURN TRUE;
  END IF;

  RETURN FALSE;
END;
$$;

GRANT EXECUTE ON FUNCTION public.verify_otp_code(TEXT, TEXT) TO anon, authenticated, service_role;

-- 5. Secure record_otp_verification function (SECURITY DEFINER)
-- Saves OTP on the database server.
CREATE OR REPLACE FUNCTION public.record_otp_verification(
  _identifier TEXT,
  _otp TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
  _clean_ident TEXT;
  _is_email BOOLEAN;
  _clean_phone TEXT;
BEGIN
  IF _identifier IS NULL OR TRIM(_identifier) = '' OR _otp IS NULL OR TRIM(_otp) = '' THEN
    RETURN FALSE;
  END IF;

  _clean_ident := TRIM(_identifier);
  _is_email := (_clean_ident LIKE '%@%');

  IF _is_email THEN
    INSERT INTO public.otp_verifications (email, identifier, otp, verified, expires_at, created_at)
    VALUES (LOWER(_clean_ident), LOWER(_clean_ident), TRIM(_otp), FALSE, now() + INTERVAL '10 minutes', now())
    ON CONFLICT (email) DO UPDATE
    SET otp = EXCLUDED.otp,
        verified = FALSE,
        expires_at = EXCLUDED.expires_at,
        created_at = now();
  ELSE
    _clean_phone := right(regexp_replace(_clean_ident, '\D', '', 'g'), 10);
    INSERT INTO public.otp_verifications (phone, identifier, otp, verified, expires_at, created_at)
    VALUES (_clean_phone, _clean_phone, TRIM(_otp), FALSE, now() + INTERVAL '10 minutes', now());
  END IF;

  RETURN TRUE;
END;
$$;

GRANT EXECUTE ON FUNCTION public.record_otp_verification(TEXT, TEXT) TO anon, authenticated, service_role;
