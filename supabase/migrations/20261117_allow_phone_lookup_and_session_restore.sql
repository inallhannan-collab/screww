-- ==============================================================================
-- Migration: Re-enable Public Read on Profiles for Phone Verification & Login
-- Date: 2026-11-17
-- ==============================================================================

-- Re-enable SELECT on public.profiles for anonymous and authenticated users.
-- This ensures:
-- 1. Unauthenticated users can log in via phone number + password (findUserByAnyPhone).
-- 2. Phone existence check (checkPhoneAlreadyExists) works reliably for homeowners & contractors.
-- 3. Cold-start session restore & auto-repair in useAuth does not wipe user sessions.
-- 4. Contractor cards, reviews, comments, and public profile views continue working seamlessly.

DROP POLICY IF EXISTS "Public can read profiles" ON public.profiles;
DROP POLICY IF EXISTS "Users can read own profile" ON public.profiles;
DROP POLICY IF EXISTS "Admins can read all profiles" ON public.profiles;
DROP POLICY IF EXISTS "Public can read contractor and supplier profiles" ON public.profiles;
DROP POLICY IF EXISTS "Allow anon phone lookup for login" ON public.profiles;

CREATE POLICY "Public can read profiles" ON public.profiles
  FOR SELECT TO anon, authenticated
  USING (true);

-- Ensure authenticated users can only update their own profile
DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
CREATE POLICY "Users can update own profile" ON public.profiles
  FOR UPDATE TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

-- Ensure authenticated users can insert their own profile
DROP POLICY IF EXISTS "Users can insert own profile" ON public.profiles;
CREATE POLICY "Users can insert own profile" ON public.profiles
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = id);

-- Ensure admins can manage all profiles
DROP POLICY IF EXISTS "Admin can manage all profiles" ON public.profiles;
CREATE POLICY "Admin can manage all profiles" ON public.profiles
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));
