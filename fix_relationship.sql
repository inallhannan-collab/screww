-- FIX: Relationship between contractor_profiles and profiles
-- Run this in your Supabase SQL Editor

-- 1. Ensure the foreign key exists for joining
ALTER TABLE public.contractor_profiles 
DROP CONSTRAINT IF EXISTS contractor_profiles_user_id_fkey;

ALTER TABLE public.contractor_profiles 
ADD CONSTRAINT contractor_profiles_user_id_fkey 
FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

-- 2. Ensure profiles table has a matching foreign key to auth.users if it was missing
ALTER TABLE public.profiles 
DROP CONSTRAINT IF EXISTS profiles_id_fkey;

ALTER TABLE public.profiles 
ADD CONSTRAINT profiles_id_fkey 
FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE;

-- 3. Restart PostgREST (Supabase) cache by reloading the schema
-- You can do this by toggling RLS on and off for a table, or just running the above ALTER.
-- Supabase usually picks this up automatically within seconds.
