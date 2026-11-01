-- ==============================================================================
-- Grant Admin Role to 7032964717
-- ==============================================================================

DO $$
DECLARE
  v_user_id uuid;
  v_phone text := '7032964717';
  v_email text := '7032964717@screww.in';
BEGIN
  -- 1. Ensure 'admin' exists in app_role enum
  IF NOT EXISTS (
    SELECT 1 FROM pg_enum e 
    JOIN pg_type t ON t.oid = e.enumtypid 
    WHERE t.typname = 'app_role' AND e.enumlabel = 'admin'
  ) THEN
    ALTER TYPE public.app_role ADD VALUE 'admin';
  END IF;

  -- 2. Find any user matching 7032964717 by phone or email in profiles or auth.users
  FOR v_user_id IN
    SELECT id FROM public.profiles 
    WHERE phone LIKE '%' || v_phone OR email = v_email
    UNION
    SELECT id FROM auth.users 
    WHERE email = v_email OR phone LIKE '%' || v_phone
  LOOP
    -- Assign 'admin' role in public.user_roles
    INSERT INTO public.user_roles (user_id, role)
    VALUES (v_user_id, 'admin'::public.app_role)
    ON CONFLICT (user_id, role) DO NOTHING;

    -- Update raw_user_meta_data in auth.users
    UPDATE auth.users
    SET raw_user_meta_data = COALESCE(raw_user_meta_data, '{}'::jsonb) || '{"role": "admin"}'::jsonb
    WHERE id = v_user_id;

    RAISE NOTICE 'Granted admin role to user_id: %', v_user_id;
  END LOOP;
END $$;

