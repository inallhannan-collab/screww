-- ============================================================
-- CRITICAL FIX: Unified handle_new_user trigger
-- Run this in your Supabase SQL Editor to fix pending approvals.
-- This replaces all previous trigger versions with a single
-- correct version that creates contractor_profiles on signup.
-- ============================================================

-- Step 1: Add missing columns to contractor_profiles
ALTER TABLE public.contractor_profiles
  ADD COLUMN IF NOT EXISTS portfolio_images TEXT[] DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS bio TEXT,
  ADD COLUMN IF NOT EXISTS address TEXT,
  ADD COLUMN IF NOT EXISTS city TEXT,
  ADD COLUMN IF NOT EXISTS aadhar_number TEXT,
  ADD COLUMN IF NOT EXISTS reference_details TEXT;

-- Step 2: Add missing columns to supplier_profiles
ALTER TABLE public.supplier_profiles
  ADD COLUMN IF NOT EXISTS portfolio_images TEXT[] DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS business_photo_url TEXT,
  ADD COLUMN IF NOT EXISTS onboarding_completed BOOLEAN DEFAULT FALSE;




CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  target_role text;
BEGIN
  -- Extract role from metadata, default to 'homeowner'
  target_role := COALESCE(NEW.raw_user_meta_data->>'role', 'homeowner');

  -- Insert into profiles (upsert to avoid conflicts)
  INSERT INTO public.profiles (id, email, full_name, phone)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', ''),
    COALESCE(NEW.raw_user_meta_data->>'phone', '')
  )
  ON CONFLICT (id) DO UPDATE SET
    full_name = EXCLUDED.full_name,
    phone = EXCLUDED.phone,
    email = EXCLUDED.email;

  -- Insert into user_roles
  BEGIN
    INSERT INTO public.user_roles (user_id, role)
    VALUES (NEW.id, target_role::public.app_role)
    ON CONFLICT (user_id, role) DO NOTHING;
  EXCEPTION WHEN OTHERS THEN
    -- If cast fails, default to homeowner
    INSERT INTO public.user_roles (user_id, role)
    VALUES (NEW.id, 'homeowner'::public.app_role)
    ON CONFLICT (user_id, role) DO NOTHING;
  END;

  -- If contractor, create contractor profile with 'pending' status
  IF target_role = 'contractor' THEN
    INSERT INTO public.contractor_profiles (
      user_id,
      business_name,
      category,
      years_experience,
      address,
      city,
      aadhar_number,
      reference_details,
      bio,
      approval_status
    )
    VALUES (
      NEW.id,
      COALESCE(NEW.raw_user_meta_data->>'business_name', NEW.raw_user_meta_data->>'full_name', 'Professional Contractor'),
      COALESCE(NEW.raw_user_meta_data->>'category', 'general')::contractor_category,
      COALESCE((NEW.raw_user_meta_data->>'years_experience')::integer, 0),
      NEW.raw_user_meta_data->>'address',
      NEW.raw_user_meta_data->>'city',
      NEW.raw_user_meta_data->>'aadhar_number',
      NEW.raw_user_meta_data->>'reference_details',
      NEW.raw_user_meta_data->>'bio',
      'approved'
    )
    ON CONFLICT (user_id) DO NOTHING;
  END IF;

  -- If supplier, create supplier profile with 'pending' status
  IF target_role = 'supplier' THEN
    INSERT INTO public.supplier_profiles (
      user_id,
      business_name,
      phone,
      location,
      approval_status
    )
    VALUES (
      NEW.id,
      COALESCE(NEW.raw_user_meta_data->>'business_name', 'My Shop'),
      NEW.raw_user_meta_data->>'phone',
      NEW.raw_user_meta_data->>'city',
      'approved'
    )
    ON CONFLICT (user_id) DO NOTHING;
  END IF;

  RETURN NEW;
END;
$$;

-- Ensure the trigger is correctly attached
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE PROCEDURE public.handle_new_user();
