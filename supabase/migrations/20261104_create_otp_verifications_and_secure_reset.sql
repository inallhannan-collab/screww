-- Migration: Create OTP Verifications Table, Secure Password Reset & Fix user_roles RLS (Resilient)
-- Date: 2026-11-04

ALTER TABLE IF EXISTS public.profiles ADD COLUMN IF NOT EXISTS phone TEXT DEFAULT '';

CREATE TABLE IF NOT EXISTS public.otp_verifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT UNIQUE,
  otp TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE public.otp_verifications ADD COLUMN IF NOT EXISTS phone TEXT;
ALTER TABLE public.otp_verifications ADD COLUMN IF NOT EXISTS identifier TEXT;
ALTER TABLE public.otp_verifications ADD COLUMN IF NOT EXISTS verified BOOLEAN DEFAULT FALSE;
ALTER TABLE public.otp_verifications ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ DEFAULT (now() + INTERVAL '10 minutes');
ALTER TABLE public.otp_verifications ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT now();

CREATE INDEX IF NOT EXISTS idx_otp_verifications_email ON public.otp_verifications(email);
CREATE INDEX IF NOT EXISTS idx_otp_verifications_phone ON public.otp_verifications(phone);
CREATE INDEX IF NOT EXISTS idx_otp_verifications_identifier ON public.otp_verifications(identifier);
CREATE INDEX IF NOT EXISTS idx_otp_verifications_expires_at ON public.otp_verifications(expires_at);

ALTER TABLE public.otp_verifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Service role full access on otp_verifications" ON public.otp_verifications;
CREATE POLICY "Service role full access on otp_verifications"
  ON public.otp_verifications FOR ALL
  TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow anon read their own pending otp verification" ON public.otp_verifications;
CREATE POLICY "Allow anon read their own pending otp verification"
  ON public.otp_verifications FOR SELECT
  TO anon, authenticated USING (expires_at > now());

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
  IF _identifier IS NULL OR _entered_otp IS NULL THEN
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

CREATE OR REPLACE FUNCTION public.reset_user_password_by_identifier(
  _identifier TEXT,
  _new_password TEXT,
  _otp TEXT DEFAULT NULL
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, extensions
AS $$
DECLARE
  _clean_phone TEXT;
  _user_id UUID;
  _calling_user_id UUID;
  _is_authorized BOOLEAN := FALSE;
  _otp_record_id UUID;
BEGIN
  IF _identifier IS NULL OR TRIM(_identifier) = '' OR _new_password IS NULL OR length(_new_password) < 6 THEN
    RETURN FALSE;
  END IF;

  _calling_user_id := auth.uid();

  -- 1. Identify Target User
  IF _identifier LIKE '%@%' THEN
    SELECT id INTO _user_id FROM auth.users WHERE LOWER(email) = LOWER(TRIM(_identifier)) LIMIT 1;
    IF _user_id IS NULL THEN
      SELECT id INTO _user_id FROM public.profiles WHERE LOWER(email) = LOWER(TRIM(_identifier)) LIMIT 1;
    END IF;
  ELSIF _identifier ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
    SELECT id INTO _user_id FROM auth.users WHERE id = _identifier::UUID LIMIT 1;
    IF _user_id IS NULL THEN
      SELECT id INTO _user_id FROM public.profiles WHERE id = _identifier::UUID LIMIT 1;
    END IF;
  ELSE
    _clean_phone := right(regexp_replace(_identifier, '\D', '', 'g'), 10);
    
    -- Check profiles by phone
    SELECT id INTO _user_id FROM public.profiles 
    WHERE phone = _clean_phone 
       OR phone = '+91' || _clean_phone 
       OR right(regexp_replace(COALESCE(phone, ''), '\D', '', 'g'), 10) = _clean_phone 
    LIMIT 1;

    -- Check auth.users by synthetic email (phone@screww.in)
    IF _user_id IS NULL THEN
      SELECT id INTO _user_id FROM auth.users WHERE email = _clean_phone || '@screww.in' LIMIT 1;
    END IF;

    -- Check auth.users by user metadata phone
    IF _user_id IS NULL THEN
      SELECT id INTO _user_id FROM auth.users 
      WHERE raw_user_meta_data->>'phone' = _clean_phone
         OR raw_user_meta_data->>'phone' = '+91' || _clean_phone
      LIMIT 1;
    END IF;
  END IF;

  IF _user_id IS NULL THEN
    RETURN FALSE;
  END IF;

  -- 2. Authorization Check:
  IF _calling_user_id IS NOT NULL AND _calling_user_id = _user_id THEN
    _is_authorized := TRUE;
  ELSIF _calling_user_id IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.user_roles WHERE user_id = _calling_user_id AND role = 'admin'
  ) THEN
    _is_authorized := TRUE;
  ELSE
    SELECT id INTO _otp_record_id
    FROM public.otp_verifications
    WHERE (
      LOWER(COALESCE(email, '')) = LOWER(TRIM(_identifier))
      OR phone = _clean_phone
      OR identifier = TRIM(_identifier)
      OR identifier = _clean_phone
    )
    AND (
      verified = TRUE
      OR (_otp IS NOT NULL AND TRIM(_otp) = otp)
    )
    AND expires_at > now()
    ORDER BY created_at DESC
    LIMIT 1;

    IF _otp_record_id IS NOT NULL THEN
      _is_authorized := TRUE;
      DELETE FROM public.otp_verifications WHERE id = _otp_record_id;
    END IF;
  END IF;

  IF NOT _is_authorized THEN
    RAISE EXCEPTION 'Unauthorized: Valid OTP verification or authenticated session is required to reset password.';
  END IF;

  -- 3. Update password hash
  UPDATE auth.users
  SET encrypted_password = crypt(_new_password, gen_salt('bf')),
      updated_at = now()
  WHERE id = _user_id;

  RETURN TRUE;
END;
$$;

GRANT EXECUTE ON FUNCTION public.reset_user_password_by_identifier(TEXT, TEXT, TEXT) TO anon, authenticated, service_role;

DROP POLICY IF EXISTS "Users can update own role" ON public.user_roles;
CREATE POLICY "Users can update own role"
  ON public.user_roles FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Admin can manage all roles" ON public.user_roles;
CREATE POLICY "Admin can manage all roles"
  ON public.user_roles FOR ALL
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));
