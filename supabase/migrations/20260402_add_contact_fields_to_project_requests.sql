-- Add customer contact fields to project_requests table
ALTER TABLE public.project_requests 
ADD COLUMN IF NOT EXISTS customer_name TEXT,
ADD COLUMN IF NOT EXISTS customer_email TEXT,
ADD COLUMN IF NOT EXISTS customer_phone TEXT;

-- Update existing records if possible (optional, but good practice)
-- This assumes homeowner_id maps correctly to profiles
UPDATE public.project_requests pr
SET 
  customer_name = p.full_name,
  customer_email = p.email,
  customer_phone = p.phone
FROM public.profiles p
WHERE pr.homeowner_id = p.id
AND (pr.customer_name IS NULL OR pr.customer_name = '');
