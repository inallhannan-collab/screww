-- Add bio field to supplier_profiles
ALTER TABLE public.supplier_profiles
  ADD COLUMN IF NOT EXISTS bio TEXT;
