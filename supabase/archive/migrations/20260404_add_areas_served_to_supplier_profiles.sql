-- Add areas_served to supplier_profiles
ALTER TABLE public.supplier_profiles
  ADD COLUMN IF NOT EXISTS areas_served TEXT[] DEFAULT '{}';

-- Migrate existing location data if any
UPDATE public.supplier_profiles
SET areas_served = ARRAY[location]
WHERE location IS NOT NULL AND (areas_served IS NULL OR array_length(areas_served, 1) IS NULL);
