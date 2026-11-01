-- =========================================================================
-- Fix Row-Level Security for job_interests table
-- Run this in your Supabase Dashboard -> SQL Editor -> New Query -> Run
-- =========================================================================

-- 1. Ensure table exists with correct schema
CREATE TABLE IF NOT EXISTS public.job_interests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id UUID REFERENCES public.job_posts(id) ON DELETE CASCADE NOT NULL,
  contractor_id UUID NOT NULL,
  message TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(job_id, contractor_id)
);

-- 2. Drop the restrictive foreign key to auth.users if present, allowing custom/phone users
ALTER TABLE IF EXISTS public.job_interests 
  DROP CONSTRAINT IF EXISTS job_interests_contractor_id_fkey;

-- 3. Enable RLS
ALTER TABLE public.job_interests ENABLE ROW LEVEL SECURITY;

-- 4. Drop all existing restrictive policies
DROP POLICY IF EXISTS "Contractors can express interest" ON public.job_interests;
DROP POLICY IF EXISTS "Contractors can read own interests" ON public.job_interests;
DROP POLICY IF EXISTS "Homeowners can read interests on own posts" ON public.job_interests;
DROP POLICY IF EXISTS "Contractors can withdraw interest" ON public.job_interests;
DROP POLICY IF EXISTS "Anyone can express interest" ON public.job_interests;
DROP POLICY IF EXISTS "Public can insert job interests" ON public.job_interests;
DROP POLICY IF EXISTS "Public can view job interests" ON public.job_interests;
DROP POLICY IF EXISTS "Public can delete job interests" ON public.job_interests;

-- 5. Create open public policies (matching job_posts in fix_rls_security.sql)
CREATE POLICY "Public can insert job interests" 
ON public.job_interests 
FOR INSERT 
TO public 
WITH CHECK (true);

CREATE POLICY "Public can view job interests" 
ON public.job_interests 
FOR SELECT 
TO public 
USING (true);

CREATE POLICY "Public can delete job interests" 
ON public.job_interests 
FOR DELETE 
TO public 
USING (true);

-- 6. Grant permissions to public/anon/authenticated/service_role
GRANT ALL ON public.job_interests TO anon, authenticated, public, service_role;
