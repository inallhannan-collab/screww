-- =========================================================================
-- SCREWW Platform: Job Posts & Interests Table Migration
-- Run this in your Supabase Dashboard -> SQL Editor -> New Query -> Run
-- =========================================================================

-- 1. Create job_posts table if it doesn't exist
CREATE TABLE IF NOT EXISTS public.job_posts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  homeowner_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  homeowner_name TEXT DEFAULT '',
  homeowner_phone TEXT DEFAULT '',
  title TEXT NOT NULL DEFAULT '',
  description TEXT DEFAULT '',
  trade_needed TEXT NOT NULL DEFAULT 'general',
  city TEXT NOT NULL DEFAULT '',
  budget_range TEXT DEFAULT '',
  urgency TEXT DEFAULT 'Flexible',
  post_type TEXT DEFAULT 'contractor', -- 'contractor', 'supplier', or 'both'
  visibility TEXT DEFAULT 'public',    -- 'public' (browse board) or 'private' (direct quote requests only)
  status TEXT DEFAULT 'open',          -- 'open', 'filled', 'closed'
  interested_count INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.job_posts ENABLE ROW LEVEL SECURITY;

-- 2. Drop existing policies if any to prevent duplicate errors
DROP POLICY IF EXISTS "Public can read open job posts" ON public.job_posts;
DROP POLICY IF EXISTS "Authenticated users can post jobs" ON public.job_posts;
DROP POLICY IF EXISTS "Owners can update own job posts" ON public.job_posts;
DROP POLICY IF EXISTS "Owners can delete own job posts" ON public.job_posts;

-- 3. Create RLS policies for job_posts
CREATE POLICY "Public can read open job posts" ON public.job_posts
  FOR SELECT USING (status = 'open' OR auth.uid() = homeowner_id);

CREATE POLICY "Authenticated users can post jobs" ON public.job_posts
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = homeowner_id);

CREATE POLICY "Owners can update own job posts" ON public.job_posts
  FOR UPDATE TO authenticated
  USING (auth.uid() = homeowner_id)
  WITH CHECK (auth.uid() = homeowner_id);

CREATE POLICY "Owners can delete own job posts" ON public.job_posts
  FOR DELETE TO authenticated
  USING (auth.uid() = homeowner_id);

-- 4. Create job_interests table if it doesn't exist
CREATE TABLE IF NOT EXISTS public.job_interests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id UUID REFERENCES public.job_posts(id) ON DELETE CASCADE NOT NULL,
  contractor_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  message TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(job_id, contractor_id)
);

-- Enable RLS
ALTER TABLE public.job_interests ENABLE ROW LEVEL SECURITY;

-- 5. Drop existing policies if any for job_interests
DROP POLICY IF EXISTS "Contractors can express interest" ON public.job_interests;
DROP POLICY IF EXISTS "Contractors can read own interests" ON public.job_interests;
DROP POLICY IF EXISTS "Homeowners can read interests on own posts" ON public.job_interests;
DROP POLICY IF EXISTS "Contractors can withdraw interest" ON public.job_interests;

-- 6. Create RLS policies for job_interests
CREATE POLICY "Contractors can express interest" ON public.job_interests
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = contractor_id);

CREATE POLICY "Contractors can read own interests" ON public.job_interests
  FOR SELECT TO authenticated
  USING (auth.uid() = contractor_id);

CREATE POLICY "Homeowners can read interests on own posts" ON public.job_interests
  FOR SELECT TO authenticated
  USING (
    job_id IN (SELECT id FROM public.job_posts WHERE homeowner_id = auth.uid())
  );

CREATE POLICY "Contractors can withdraw interest" ON public.job_interests
  FOR DELETE TO authenticated
  USING (auth.uid() = contractor_id);

-- 7. Trigger function to auto-update interested_count on job_posts
CREATE OR REPLACE FUNCTION public.update_job_interested_count()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE public.job_posts SET interested_count = interested_count + 1 WHERE id = NEW.job_id;
  ELSIF TG_OP = 'DELETE' THEN
    UPDATE public.job_posts SET interested_count = GREATEST(0, interested_count - 1) WHERE id = OLD.job_id;
  END IF;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS on_job_interest_change ON public.job_interests;

CREATE TRIGGER on_job_interest_change
  AFTER INSERT OR DELETE ON public.job_interests
  FOR EACH ROW EXECUTE FUNCTION public.update_job_interested_count();
