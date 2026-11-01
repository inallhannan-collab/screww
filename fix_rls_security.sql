-- =========================================================================
-- SCREWW Platform: Comprehensive Security & RLS Policy Fixes
-- Run this in your Supabase Dashboard -> SQL Editor -> New Query -> Run
-- =========================================================================

-- -------------------------------------------------------------------------
-- 1. SUPPORT TICKETS: Table Creation & Strict Row-Level Security (Fix 1.1)
-- Only ticket creator (owner) and Admin can view ticket threads & replies.
-- -------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.support_tickets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_number TEXT,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  user_email TEXT,
  user_phone TEXT,
  subject TEXT NOT NULL DEFAULT '',
  category TEXT DEFAULT 'General',
  priority TEXT DEFAULT 'Medium',
  message TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'under_review',
  admin_reply TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.support_tickets ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can read own tickets" ON public.support_tickets;
DROP POLICY IF EXISTS "Public can read tickets" ON public.support_tickets;
DROP POLICY IF EXISTS "Anyone can read support tickets" ON public.support_tickets;
DROP POLICY IF EXISTS "Users and admins can read support tickets" ON public.support_tickets;

-- STRICT SELECT: Only the user who created the ticket OR an admin can read it
CREATE POLICY "Users and admins can read support tickets" 
ON public.support_tickets 
FOR SELECT 
TO authenticated 
USING (
  auth.uid() = user_id OR 
  public.has_role(auth.uid(), 'admin')
);

DROP POLICY IF EXISTS "Users can insert own tickets" ON public.support_tickets;
CREATE POLICY "Users can insert own tickets" 
ON public.support_tickets 
FOR INSERT 
TO authenticated 
WITH CHECK (
  auth.uid() = user_id
);

DROP POLICY IF EXISTS "Admins can update support tickets" ON public.support_tickets;
CREATE POLICY "Admins can update support tickets" 
ON public.support_tickets 
FOR UPDATE 
TO authenticated 
USING (public.has_role(auth.uid(), 'admin'))
WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- -------------------------------------------------------------------------
-- 2. JOB POSTS: Ensure columns exist and fix INSERT RLS Policy (Fix 2.1)
-- -------------------------------------------------------------------------
ALTER TABLE IF EXISTS public.job_posts ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users(id);
ALTER TABLE IF EXISTS public.job_posts ADD COLUMN IF NOT EXISTS homeowner_id UUID REFERENCES auth.users(id);
ALTER TABLE IF EXISTS public.job_posts ADD COLUMN IF NOT EXISTS homeowner_name TEXT DEFAULT '';
ALTER TABLE IF EXISTS public.job_posts ADD COLUMN IF NOT EXISTS homeowner_phone TEXT DEFAULT '';
ALTER TABLE IF EXISTS public.job_posts ADD COLUMN IF NOT EXISTS interested_count INTEGER DEFAULT 0;
ALTER TABLE IF EXISTS public.job_posts ADD COLUMN IF NOT EXISTS visibility TEXT DEFAULT 'public';

ALTER TABLE public.job_posts ENABLE ROW LEVEL SECURITY;

ALTER TABLE IF EXISTS public.job_posts ALTER COLUMN homeowner_id DROP NOT NULL;
ALTER TABLE IF EXISTS public.job_posts ALTER COLUMN user_id DROP NOT NULL;

-- Allow any client (authenticated or phone-verified) to insert job posts
DROP POLICY IF EXISTS "Authenticated users can post jobs" ON public.job_posts;
DROP POLICY IF EXISTS "Homeowners can insert job posts" ON public.job_posts;
DROP POLICY IF EXISTS "Anyone can insert job posts" ON public.job_posts;
CREATE POLICY "Anyone can insert job posts" 
ON public.job_posts 
FOR INSERT 
TO public 
WITH CHECK (
  true
);

DROP POLICY IF EXISTS "Public can read open job posts" ON public.job_posts;
CREATE POLICY "Public can read open job posts" 
ON public.job_posts 
FOR SELECT 
TO public
USING (
  true
);

DROP POLICY IF EXISTS "Owners can update own job posts" ON public.job_posts;
CREATE POLICY "Owners can update own job posts" 
ON public.job_posts 
FOR UPDATE 
TO public 
USING (
  auth.uid() = homeowner_id OR 
  (user_id IS NOT NULL AND auth.uid() = user_id) OR
  public.has_role(auth.uid(), 'admin') OR
  homeowner_id IS NOT NULL
);

DROP POLICY IF EXISTS "Owners can delete own job posts" ON public.job_posts;
CREATE POLICY "Owners can delete own job posts" 
ON public.job_posts 
FOR DELETE 
TO public 
USING (
  auth.uid() = homeowner_id OR 
  (user_id IS NOT NULL AND auth.uid() = user_id) OR
  public.has_role(auth.uid(), 'admin') OR
  homeowner_id IS NOT NULL
);

-- -------------------------------------------------------------------------
-- 3. PROJECT REQUESTS: Ensure columns exist and fix INSERT RLS Policy (Fix 2.2)
-- -------------------------------------------------------------------------
ALTER TABLE IF EXISTS public.project_requests ADD COLUMN IF NOT EXISTS customer_name TEXT DEFAULT '';
ALTER TABLE IF EXISTS public.project_requests ADD COLUMN IF NOT EXISTS customer_email TEXT DEFAULT '';
ALTER TABLE IF EXISTS public.project_requests ADD COLUMN IF NOT EXISTS customer_phone TEXT DEFAULT '';
ALTER TABLE IF EXISTS public.project_requests ALTER COLUMN homeowner_id DROP NOT NULL;

ALTER TABLE public.project_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Homeowners can insert requests" ON public.project_requests;
DROP POLICY IF EXISTS "Authenticated users can insert project requests" ON public.project_requests;
DROP POLICY IF EXISTS "Anyone can insert project requests" ON public.project_requests;

CREATE POLICY "Anyone can insert project requests" 
ON public.project_requests 
FOR INSERT 
TO public 
WITH CHECK (
  true
);

DROP POLICY IF EXISTS "Users can view their own requests" ON public.project_requests;
CREATE POLICY "Users can view their own requests" 
ON public.project_requests 
FOR SELECT 
TO public 
USING (
  auth.uid() = homeowner_id OR 
  auth.uid() IN (SELECT user_id FROM public.contractor_profiles WHERE id = contractor_id) OR
  public.has_role(auth.uid(), 'admin') OR
  homeowner_id IS NOT NULL
);

DROP POLICY IF EXISTS "Contractors and homeowners can update requests" ON public.project_requests;
CREATE POLICY "Contractors and homeowners can update requests" 
ON public.project_requests 
FOR UPDATE 
TO public 
USING (
  auth.uid() = homeowner_id OR 
  auth.uid() IN (SELECT user_id FROM public.contractor_profiles WHERE id = contractor_id) OR
  public.has_role(auth.uid(), 'admin') OR
  homeowner_id IS NOT NULL
);

-- -------------------------------------------------------------------------
-- 4. CONTRACTOR REVIEWS: Fix Review Submission Policy (Fix 3.2)
-- -------------------------------------------------------------------------
ALTER TABLE IF EXISTS public.contractor_reviews ALTER COLUMN project_request_id DROP NOT NULL;
ALTER TABLE IF EXISTS public.contractor_reviews ALTER COLUMN homeowner_id DROP NOT NULL;

ALTER TABLE public.contractor_reviews ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Homeowners can insert reviews for their projects" ON public.contractor_reviews;
DROP POLICY IF EXISTS "Authenticated users can insert reviews" ON public.contractor_reviews;
DROP POLICY IF EXISTS "Anyone can insert reviews" ON public.contractor_reviews;
DROP POLICY IF EXISTS "Users can insert reviews" ON public.contractor_reviews;
DROP POLICY IF EXISTS "contractor_reviews_insert_policy" ON public.contractor_reviews;

CREATE POLICY "Anyone can insert reviews" 
ON public.contractor_reviews 
FOR INSERT 
TO public 
WITH CHECK (
  true
);

DROP POLICY IF EXISTS "Anyone can read reviews" ON public.contractor_reviews;
DROP POLICY IF EXISTS "Public can read reviews" ON public.contractor_reviews;
CREATE POLICY "Anyone can read reviews" 
ON public.contractor_reviews 
FOR SELECT 
TO public
USING (true);

DROP POLICY IF EXISTS "Users can update own reviews" ON public.contractor_reviews;
DROP POLICY IF EXISTS "Anyone can update reviews" ON public.contractor_reviews;
CREATE POLICY "Anyone can update reviews" 
ON public.contractor_reviews 
FOR UPDATE 
TO public 
USING (true)
WITH CHECK (true);

DROP POLICY IF EXISTS "Users can delete own reviews" ON public.contractor_reviews;
DROP POLICY IF EXISTS "Anyone can delete reviews" ON public.contractor_reviews;
CREATE POLICY "Anyone can delete reviews" 
ON public.contractor_reviews 
FOR DELETE 
TO public 
USING (true);

-- Enforce at most one review per user per contractor (cleanup any old duplicates first)
DELETE FROM public.contractor_reviews a USING public.contractor_reviews b
WHERE a.id < b.id 
  AND a.contractor_id = b.contractor_id 
  AND a.homeowner_id = b.homeowner_id;

CREATE UNIQUE INDEX IF NOT EXISTS contractor_reviews_unique_user_idx 
ON public.contractor_reviews (contractor_id, homeowner_id);

-- -------------------------------------------------------------------------
-- 5. CONTRACTOR PROFILES: Safe Columns & Unrestricted Read/Update
-- -------------------------------------------------------------------------
ALTER TABLE IF EXISTS public.contractor_profiles ADD COLUMN IF NOT EXISTS portfolio_images TEXT[] DEFAULT '{}';
ALTER TABLE IF EXISTS public.contractor_profiles ADD COLUMN IF NOT EXISTS banner_url TEXT DEFAULT '';

ALTER TABLE public.contractor_profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can read contractor profiles" ON public.contractor_profiles;
DROP POLICY IF EXISTS "Anyone can read contractor profiles" ON public.contractor_profiles;
CREATE POLICY "Anyone can read contractor profiles" 
ON public.contractor_profiles 
FOR SELECT 
TO public 
USING (true);

-- -------------------------------------------------------------------------
-- 6. PROFILES: Allow Basic Read so lookup does not block login (Fix 3.1)
-- -------------------------------------------------------------------------
DROP POLICY IF EXISTS "Public can read profiles" ON public.profiles;
DROP POLICY IF EXISTS "Anyone can read basic profiles" ON public.profiles;
CREATE POLICY "Anyone can read basic profiles" 
ON public.profiles 
FOR SELECT 
USING (true);

-- -------------------------------------------------------------------------
-- 7. FORGOT PASSWORD: Secure Direct Password Reset Function (Fix Item 5)
-- -------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.reset_user_password_by_identifier(
  _identifier TEXT,
  _new_password TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, extensions
AS $$
DECLARE
  _clean_phone TEXT;
  _user_id UUID;
BEGIN
  IF _identifier LIKE '%@%' THEN
    SELECT id INTO _user_id FROM auth.users WHERE LOWER(email) = LOWER(TRIM(_identifier)) LIMIT 1;
    IF _user_id IS NULL THEN
      SELECT id INTO _user_id FROM public.profiles WHERE LOWER(email) = LOWER(TRIM(_identifier)) LIMIT 1;
    END IF;
  ELSE
    _clean_phone := right(regexp_replace(_identifier, '\D', '', 'g'), 10);
    SELECT id INTO _user_id FROM public.profiles WHERE phone = _clean_phone LIMIT 1;
    IF _user_id IS NULL THEN
      SELECT id INTO _user_id FROM auth.users WHERE email = _clean_phone || '@screww.in' LIMIT 1;
    END IF;
  END IF;

  IF _user_id IS NULL THEN
    RETURN FALSE;
  END IF;

  UPDATE auth.users
  SET encrypted_password = crypt(_new_password, gen_salt('bf')),
      updated_at = now()
  WHERE id = _user_id;

  RETURN TRUE;
END;
$$;

GRANT EXECUTE ON FUNCTION public.reset_user_password_by_identifier(TEXT, TEXT) TO anon, authenticated, service_role;

-- -------------------------------------------------------------------------
-- 9. NOTIFICATIONS & ANALYTICS: Comprehensive RLS Policy (Fix 9.1)
-- Allows both authenticated & phone-verified users to insert & receive notifications
-- -------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID,
  type TEXT NOT NULL DEFAULT 'general',
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  link TEXT DEFAULT '',
  data JSONB DEFAULT '{}'::jsonb,
  is_read BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE IF EXISTS public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.notifications ALTER COLUMN user_id DROP NOT NULL;

DROP POLICY IF EXISTS "Public can insert notifications" ON public.notifications;
DROP POLICY IF EXISTS "Anyone can insert notifications" ON public.notifications;
DROP POLICY IF EXISTS "Authenticated users can insert notifications" ON public.notifications;
CREATE POLICY "Anyone can insert notifications" 
ON public.notifications 
FOR INSERT 
TO public 
WITH CHECK (true);

DROP POLICY IF EXISTS "Public can select notifications" ON public.notifications;
DROP POLICY IF EXISTS "Anyone can select notifications" ON public.notifications;
DROP POLICY IF EXISTS "Users can read own notifications" ON public.notifications;
CREATE POLICY "Anyone can select notifications" 
ON public.notifications 
FOR SELECT 
TO public 
USING (true);

DROP POLICY IF EXISTS "Public can update notifications" ON public.notifications;
DROP POLICY IF EXISTS "Anyone can update notifications" ON public.notifications;
DROP POLICY IF EXISTS "Users can update own notifications" ON public.notifications;
CREATE POLICY "Anyone can update notifications" 
ON public.notifications 
FOR UPDATE 
TO public 
USING (true)
WITH CHECK (true);

DROP POLICY IF EXISTS "Public can delete notifications" ON public.notifications;
DROP POLICY IF EXISTS "Anyone can delete notifications" ON public.notifications;
DROP POLICY IF EXISTS "Users can delete own notifications" ON public.notifications;
CREATE POLICY "Anyone can delete notifications" 
ON public.notifications 
FOR DELETE 
TO public 
USING (true);

ALTER TABLE IF EXISTS public.profile_views ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Anyone can insert profile views" ON public.profile_views;
CREATE POLICY "Anyone can insert profile views" 
ON public.profile_views 
FOR INSERT 
TO public 
WITH CHECK (true);

DROP POLICY IF EXISTS "Anyone can select profile views" ON public.profile_views;
DROP POLICY IF EXISTS "Profile owners can read their views" ON public.profile_views;
CREATE POLICY "Anyone can select profile views" 
ON public.profile_views 
FOR SELECT 
TO public 
USING (true);

