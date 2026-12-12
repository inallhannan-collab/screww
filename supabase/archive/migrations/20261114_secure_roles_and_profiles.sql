-- ==============================================================================
-- Migration: Secure user_roles Privilege Escalation, Protect Profiles PII,
-- and Harden Trust Score Components
-- ==============================================================================

-- 1. FIX USER_ROLES PRIVILEGE ESCALATION
-- Ensure normal authenticated users can NEVER assign themselves the 'admin' role.
DROP POLICY IF EXISTS "Users can update own role" ON public.user_roles;
CREATE POLICY "Users can update own role"
  ON public.user_roles FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (
    auth.uid() = user_id 
    AND role IN ('homeowner', 'contractor', 'supplier')
  );

DROP POLICY IF EXISTS "Users can insert own role" ON public.user_roles;
CREATE POLICY "Users can insert own role"
  ON public.user_roles FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = user_id 
    AND role IN ('homeowner', 'contractor', 'supplier')
  );

DROP POLICY IF EXISTS "Admin can manage all roles" ON public.user_roles;
DROP POLICY IF EXISTS "Admins can manage all roles" ON public.user_roles;
CREATE POLICY "Admins can manage all roles"
  ON public.user_roles FOR ALL
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));


-- 2. SECURE PROFILES PII (PREVENT ANONYMOUS SCRAPING OF HOMEOWNER PHONES & EMAILS)
-- Drop the permissive public SELECT policy
DROP POLICY IF EXISTS "Public can read profiles" ON public.profiles;
DROP POLICY IF EXISTS "Users can read own profile" ON public.profiles;
DROP POLICY IF EXISTS "Admins can read all profiles" ON public.profiles;
DROP POLICY IF EXISTS "Public can read contractor and supplier profiles" ON public.profiles;

-- Authenticated users can view their own profile
CREATE POLICY "Users can read own profile" ON public.profiles
  FOR SELECT TO authenticated
  USING (auth.uid() = id);

-- Admins can view all profiles
CREATE POLICY "Admins can read all profiles" ON public.profiles
  FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

-- Public/Authenticated users can view contractor and supplier business profiles
CREATE POLICY "Public can read contractor and supplier profiles" ON public.profiles
  FOR SELECT
  USING (
    id IN (SELECT user_id FROM public.contractor_profiles WHERE user_id IS NOT NULL)
    OR id IN (SELECT user_id FROM public.supplier_profiles WHERE user_id IS NOT NULL)
  );


-- 3. HARDEN TRUST SCORES AGAINST ARBITRARY CONTRACTOR TAMPERING
DROP POLICY IF EXISTS "System can manage trust scores" ON public.trust_score_components;
DROP POLICY IF EXISTS "Admins can manage trust scores" ON public.trust_score_components;
CREATE POLICY "Admins can manage trust scores" ON public.trust_score_components
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));


-- 4. INITIALIZE AUTHENTICATED ADMIN ACCOUNTS IN AUTH.USERS
-- Ensures authorized admin accounts (8143813994 and 7032964717) are verified and have the admin role
DO $$
DECLARE
  v_admin RECORD;
  v_admin_users CURSOR FOR
    SELECT '8143813994' AS phone, '8143813994@screww.in' AS email
    UNION ALL
    SELECT '7032964717' AS phone, '7032964717@screww.in' AS email;
  v_uid UUID;
BEGIN
  -- Ensure 'admin' is in app_role enum
  IF NOT EXISTS (
    SELECT 1 FROM pg_enum e 
    JOIN pg_type t ON t.oid = e.enumtypid 
    WHERE t.typname = 'app_role' AND e.enumlabel = 'admin'
  ) THEN
    ALTER TYPE public.app_role ADD VALUE 'admin';
  END IF;

  FOR v_admin IN v_admin_users LOOP
    -- Find existing user ID
    SELECT id INTO v_uid FROM auth.users WHERE email = v_admin.email OR phone = v_admin.phone LIMIT 1;
    
    IF v_uid IS NULL THEN
      SELECT id INTO v_uid FROM public.profiles WHERE phone = v_admin.phone OR email = v_admin.email LIMIT 1;
    END IF;

    IF v_uid IS NOT NULL THEN
      -- Grant admin role
      INSERT INTO public.user_roles (user_id, role)
      VALUES (v_uid, 'admin'::public.app_role)
      ON CONFLICT (user_id, role) DO NOTHING;

      -- Set metadata in auth.users
      UPDATE auth.users
      SET raw_user_meta_data = COALESCE(raw_user_meta_data, '{}'::jsonb) || jsonb_build_object('role', 'admin', 'phone', v_admin.phone)
      WHERE id = v_uid;
    END IF;
  END LOOP;
END $$;

