
-- Add portfolio_images to contractor_profiles
ALTER TABLE public.contractor_profiles 
ADD COLUMN IF NOT EXISTS portfolio_images TEXT[] DEFAULT '{}';

-- Add portfolio_images to supplier_profiles
ALTER TABLE public.supplier_profiles 
ADD COLUMN IF NOT EXISTS portfolio_images TEXT[] DEFAULT '{}';

-- Fix RLS for profiles table to allow users to update their own avatar_url
-- Assuming a 'profiles' table exists with user_id or id as primary key linked to auth.uid()
DO $$ 
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies 
        WHERE tablename = 'profiles' AND policyname = 'Users can update own profile'
    ) THEN
        CREATE POLICY "Users can update own profile" ON public.profiles
        FOR UPDATE USING (auth.uid() = id);
    END IF;
END $$;

-- Fix RLS for contractor_profiles
DO $$ 
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies 
        WHERE tablename = 'contractor_profiles' AND policyname = 'Contractors can update own profile'
    ) THEN
        CREATE POLICY "Contractors can update own profile" ON public.contractor_profiles
        FOR UPDATE USING (auth.uid() = user_id);
    END IF;
END $$;

-- Fix RLS for supplier_profiles
DO $$ 
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies 
        WHERE tablename = 'supplier_profiles' AND policyname = 'Suppliers can update own profile'
    ) THEN
        CREATE POLICY "Suppliers can update own profile" ON public.supplier_profiles
        FOR UPDATE USING (auth.uid() = user_id);
    END IF;
END $$;
