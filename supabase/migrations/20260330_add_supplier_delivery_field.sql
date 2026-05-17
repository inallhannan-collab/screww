-- Add delivery_time field to supplier_profiles
ALTER TABLE public.supplier_profiles
  ADD COLUMN IF NOT EXISTS delivery_time TEXT;
