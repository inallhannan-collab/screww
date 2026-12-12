-- =========================================================================
-- SCREWW Platform: Contractor Project Experiences & Timeline Migration
-- Table: public.contractor_project_experiences
-- =========================================================================

CREATE TABLE IF NOT EXISTS public.contractor_project_experiences (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  contractor_id UUID NOT NULL,
  project_title TEXT NOT NULL,
  project_type TEXT NOT NULL DEFAULT 'Residential Construction',
  description TEXT,
  start_month INTEGER NOT NULL CHECK (start_month >= 1 AND start_month <= 12),
  start_year INTEGER NOT NULL CHECK (start_year >= 1950 AND start_year <= 2100),
  end_month INTEGER CHECK (end_month IS NULL OR (end_month >= 1 AND end_month <= 12)),
  end_year INTEGER CHECK (end_year IS NULL OR (end_year >= 1950 AND end_year <= 2100)),
  is_ongoing BOOLEAN NOT NULL DEFAULT FALSE,
  client_name TEXT,
  client_phone TEXT,
  project_location TEXT,
  project_budget NUMERIC,
  project_images TEXT[] DEFAULT ARRAY[]::TEXT[],
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_contractor_proj_exp_contractor_id 
  ON public.contractor_project_experiences(contractor_id);

CREATE INDEX IF NOT EXISTS idx_contractor_proj_exp_timeline 
  ON public.contractor_project_experiences(is_ongoing DESC, end_year DESC NULLS FIRST, end_month DESC NULLS FIRST, start_year DESC, start_month DESC);

-- Enable Row Level Security
ALTER TABLE public.contractor_project_experiences ENABLE ROW LEVEL SECURITY;

-- Drop existing policies if any
DROP POLICY IF EXISTS "Public can view non-private project experiences" ON public.contractor_project_experiences;
DROP POLICY IF EXISTS "Contractors can insert own project experiences" ON public.contractor_project_experiences;
DROP POLICY IF EXISTS "Contractors can update own project experiences" ON public.contractor_project_experiences;
DROP POLICY IF EXISTS "Contractors can delete own project experiences" ON public.contractor_project_experiences;

-- Public can read project experiences (Frontend queries must omit client_phone for public views)
CREATE POLICY "Public can view non-private project experiences"
  ON public.contractor_project_experiences
  FOR SELECT
  USING (true);

-- Authenticated contractors can insert their own project records
CREATE POLICY "Contractors can insert own project experiences"
  ON public.contractor_project_experiences
  FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = contractor_id
    OR auth.uid() IN (SELECT user_id FROM public.contractor_profiles WHERE id = contractor_id)
  );

-- Authenticated contractors can update their own project records
CREATE POLICY "Contractors can update own project experiences"
  ON public.contractor_project_experiences
  FOR UPDATE
  TO authenticated
  USING (
    auth.uid() = contractor_id
    OR auth.uid() IN (SELECT user_id FROM public.contractor_profiles WHERE id = contractor_id)
  )
  WITH CHECK (
    auth.uid() = contractor_id
    OR auth.uid() IN (SELECT user_id FROM public.contractor_profiles WHERE id = contractor_id)
  );

-- Authenticated contractors can delete their own project records
CREATE POLICY "Contractors can delete own project experiences"
  ON public.contractor_project_experiences
  FOR DELETE
  TO authenticated
  USING (
    auth.uid() = contractor_id
    OR auth.uid() IN (SELECT user_id FROM public.contractor_profiles WHERE id = contractor_id)
  );

-- Public secure view that excludes private client_phone
CREATE OR REPLACE VIEW public.public_contractor_project_experiences AS
  SELECT
    id,
    contractor_id,
    project_title,
    project_type,
    description,
    start_month,
    start_year,
    end_month,
    end_year,
    is_ongoing,
    client_name,
    project_location,
    project_budget,
    project_images,
    created_at,
    updated_at
  FROM public.contractor_project_experiences;

