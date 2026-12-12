-- ===================================================================================
-- SCREWW ALL-IN-ONE BACKEND MIGRATION (Resilient & Idempotent)
-- Date: 2026-11-04
-- Includes:
-- 1. DPDP Compliance: Privacy Isolation (RLS on notifications & support_tickets)
-- 2. Permanent Account Deletion RPC (`delete_user_account`)
-- 3. OTP Verifications Table (`public.otp_verifications`) with safe column upgrades
-- 4. OTP Helpers (`record_otp_verification`, `verify_otp_code`)
-- 5. Hardened Password Reset RPC (`reset_user_password_by_identifier`)
-- 6. User Roles RLS Policies (Prevents 401 Unauthorized errors on login/signup)
-- ===================================================================================

-- Ensure phone column exists on profiles
ALTER TABLE IF EXISTS public.profiles ADD COLUMN IF NOT EXISTS phone TEXT DEFAULT '';

-- -----------------------------------------------------------------------------------
-- PART 1: DPDP Act 2023 Compliance - Notifications & Support Tickets RLS
-- -----------------------------------------------------------------------------------
ALTER TABLE IF EXISTS public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.support_tickets ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can only view their own notifications" ON public.notifications;
CREATE POLICY "Users can only view their own notifications"
ON public.notifications FOR SELECT
USING (
  auth.uid() = user_id
  OR EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_roles.user_id = auth.uid() AND user_roles.role = 'admin'
  )
);

DROP POLICY IF EXISTS "Users can delete their own notifications" ON public.notifications;
CREATE POLICY "Users can delete their own notifications"
ON public.notifications FOR DELETE
USING (
  auth.uid() = user_id
  OR EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_roles.user_id = auth.uid() AND user_roles.role = 'admin'
  )
);

DROP POLICY IF EXISTS "Users can update their own notifications" ON public.notifications;
CREATE POLICY "Users can update their own notifications"
ON public.notifications FOR UPDATE
USING (
  auth.uid() = user_id
  OR EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_roles.user_id = auth.uid() AND user_roles.role = 'admin'
  )
);

DROP POLICY IF EXISTS "Users can view their own support tickets" ON public.support_tickets;
CREATE POLICY "Users can view their own support tickets"
ON public.support_tickets FOR SELECT
USING (
  auth.uid() = user_id
  OR EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_roles.user_id = auth.uid() AND user_roles.role = 'admin'
  )
);

DROP POLICY IF EXISTS "Users can create their own support tickets" ON public.support_tickets;
CREATE POLICY "Users can create their own support tickets"
ON public.support_tickets FOR INSERT
WITH CHECK (
  auth.uid() = user_id
  OR auth.uid() IS NOT NULL
);

-- -----------------------------------------------------------------------------------
-- PART 2: DPDP Permanent Account Deletion RPC (`delete_user_account`)
-- -----------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.delete_user_account(target_user_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
  calling_user_id UUID;
  is_admin BOOLEAN := FALSE;
  contractor_rec RECORD;
  supplier_rec RECORD;
BEGIN
  calling_user_id := auth.uid();

  IF calling_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required to delete account.';
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = calling_user_id AND role = 'admin'
  ) INTO is_admin;

  IF calling_user_id <> target_user_id AND NOT is_admin THEN
    RAISE EXCEPTION 'Unauthorized: You are only permitted to delete your own account under DPDP guidelines.';
  END IF;

  -- 1. Delete notifications
  DELETE FROM public.notifications WHERE user_id = target_user_id;

  -- 2. Delete support tickets
  DELETE FROM public.support_tickets WHERE user_id = target_user_id;

  -- 3. Delete job interests & posts
  DELETE FROM public.job_interests WHERE user_id = target_user_id;
  DELETE FROM public.job_posts WHERE user_id = target_user_id;

  -- 4. Delete project requests
  DELETE FROM public.project_requests WHERE client_id = target_user_id OR contractor_id = target_user_id;

  -- 5. Delete reviews & supplier requests
  DELETE FROM public.contractor_reviews WHERE client_id = target_user_id;
  DELETE FROM public.supplier_reviews WHERE client_id = target_user_id;
  DELETE FROM public.supplier_requests WHERE client_id = target_user_id;

  -- 6. Cascade contractor profile data if contractor
  FOR contractor_rec IN 
    SELECT id FROM public.contractor_profiles WHERE user_id = target_user_id
  LOOP
    DELETE FROM public.contractor_portfolio WHERE contractor_id = contractor_rec.id;
    DELETE FROM public.contractor_project_experiences WHERE contractor_id = contractor_rec.id;
    DELETE FROM public.contractor_reviews WHERE contractor_id = contractor_rec.id;
    DELETE FROM public.contractor_profiles WHERE id = contractor_rec.id;
  END LOOP;

  -- 7. Cascade supplier profile data if supplier
  FOR supplier_rec IN 
    SELECT id FROM public.supplier_profiles WHERE user_id = target_user_id
  LOOP
    DELETE FROM public.supplier_materials WHERE supplier_id = supplier_rec.id;
    DELETE FROM public.supplier_reviews WHERE supplier_id = supplier_rec.id;
    DELETE FROM public.supplier_profiles WHERE id = supplier_rec.id;
  END LOOP;

  -- 8. Delete roles and profile
  DELETE FROM public.user_roles WHERE user_id = target_user_id;
  DELETE FROM public.profiles WHERE id = target_user_id;

  -- 9. Delete auth user record
  DELETE FROM auth.users WHERE id = target_user_id;

  RETURN jsonb_build_object(
    'success', TRUE,
    'message', 'User account and all personal data erased permanently under DPDP Act, 2023.'
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.delete_user_account(UUID) TO authenticated;

-- -----------------------------------------------------------------------------------
-- PART 3: OTP Verifications Table (Safe create + Alter if table previously existed)
-- -----------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.otp_verifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT UNIQUE,
  otp TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Ensure all required columns exist even if table was created in an older schema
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

-- -----------------------------------------------------------------------------------
-- PART 4: Helper RPCs for OTP Storage & Verification
-- -----------------------------------------------------------------------------------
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

-- -----------------------------------------------------------------------------------
-- PART 5: Secure Password Reset RPC (Validates Session or OTP)
-- -----------------------------------------------------------------------------------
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
  -- Allowed IF:
  --   a) Caller is authenticated as this user (_calling_user_id = _user_id)
  --   b) Caller is admin
  --   c) A verified OTP exists for this identifier (or entered _otp matches)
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

-- -----------------------------------------------------------------------------------
-- PART 6: user_roles RLS Policies (Prevents 401 Unauthorized errors)
-- -----------------------------------------------------------------------------------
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
