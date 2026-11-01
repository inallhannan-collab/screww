-- ==============================================================================
-- FIX: Remove mistakenly linked phone number from email user account
-- Run this in your Supabase SQL Editor to clear the phone number from b23392@students.iitmandi.ac.in
-- ==============================================================================

-- 1. Remove phone number from public.profiles
UPDATE public.profiles
SET phone = NULL
WHERE email = 'b23392@students.iitmandi.ac.in';

-- 2. Remove phone from contractor_profiles reference_contacts JSON
UPDATE public.contractor_profiles
SET reference_contacts = CASE 
  WHEN reference_contacts IS NOT NULL AND jsonb_typeof(reference_contacts::jsonb) = 'object'
  THEN (reference_contacts::jsonb - 'phone')
  ELSE reference_contacts
END
WHERE user_id IN (
  SELECT id FROM public.profiles WHERE email = 'b23392@students.iitmandi.ac.in'
);

