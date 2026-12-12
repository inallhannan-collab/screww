-- =========================================================================
-- SCREWW: Enhanced Direct Password Reset by Identifier
-- Supports Email, 10-digit Phone, +91 Phone, Synthetic Email, and User UUID
-- =========================================================================

CREATE OR REPLACE FUNCTION public.reset_user_password_by_identifier(
  _identifier TEXT,
  _new_password TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, extensions
AS $$
DECLARE
  _clean_phone TEXT;
  _user_id UUID;
BEGIN
  IF _identifier IS NULL OR TRIM(_identifier) = '' OR _new_password IS NULL OR length(_new_password) < 6 THEN
    RETURN FALSE;
  END IF;

  -- 1. If identifier is an email (real email or synthetic phone@screww.in)
  IF _identifier LIKE '%@%' THEN
    SELECT id INTO _user_id FROM auth.users WHERE LOWER(email) = LOWER(TRIM(_identifier)) LIMIT 1;
    IF _user_id IS NULL THEN
      SELECT id INTO _user_id FROM public.profiles WHERE LOWER(email) = LOWER(TRIM(_identifier)) LIMIT 1;
    END IF;

  -- 2. If identifier is a UUID (user_id)
  ELSIF _identifier ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
    SELECT id INTO _user_id FROM auth.users WHERE id = _identifier::UUID LIMIT 1;
    IF _user_id IS NULL THEN
      SELECT id INTO _user_id FROM public.profiles WHERE id = _identifier::UUID LIMIT 1;
    END IF;

  -- 3. If identifier is a Phone number
  ELSE
    _clean_phone := right(regexp_replace(_identifier, '\D', '', 'g'), 10);
    
    -- Check profiles by exact 10 digits or with +91 prefix
    SELECT id INTO _user_id FROM public.profiles 
    WHERE phone = _clean_phone 
       OR phone = '+91' || _clean_phone 
       OR right(regexp_replace(phone, '\D', '', 'g'), 10) = _clean_phone 
    LIMIT 1;

    -- Check auth.users by synthetic email (phone@screww.in)
    IF _user_id IS NULL THEN
      SELECT id INTO _user_id FROM auth.users WHERE email = _clean_phone || '@screww.in' LIMIT 1;
    END IF;

    -- Check auth.users by phone column if populated
    IF _user_id IS NULL THEN
      SELECT id INTO _user_id FROM auth.users 
      WHERE phone = _clean_phone 
         OR phone = '+91' || _clean_phone 
         OR phone = '91' || _clean_phone 
      LIMIT 1;
    END IF;
  END IF;

  -- User not found in database
  IF _user_id IS NULL THEN
    RETURN FALSE;
  END IF;

  -- Update encrypted password using standard PostgreSQL bcrypt
  UPDATE auth.users
  SET encrypted_password = crypt(_new_password, gen_salt('bf')),
      updated_at = now()
  WHERE id = _user_id;

  RETURN TRUE;
END;
$$;

GRANT EXECUTE ON FUNCTION public.reset_user_password_by_identifier(TEXT, TEXT) TO anon, authenticated, service_role;

