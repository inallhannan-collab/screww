-- =========================================================================
-- SCREWW Platform: Notifications & Profile Views Analytics Migration
-- Run this in your Supabase Dashboard -> SQL Editor -> New Query -> Run
-- =========================================================================

-- 1. Create notifications table
CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  type TEXT NOT NULL DEFAULT 'general', -- 'proposal_accepted', 'project_status_update', 'quote_update', 'profile_view', 'new_request', 'new_inquiry', 'job_interest'
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  link TEXT DEFAULT '',
  data JSONB DEFAULT '{}'::jsonb,
  is_read BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

-- Drop existing policies if any
DROP POLICY IF EXISTS "Users can read own notifications" ON public.notifications;
DROP POLICY IF EXISTS "Users can update own notifications" ON public.notifications;
DROP POLICY IF EXISTS "Authenticated users can insert notifications" ON public.notifications;
DROP POLICY IF EXISTS "Users can delete own notifications" ON public.notifications;

-- Create policies for notifications
CREATE POLICY "Users can read own notifications" ON public.notifications
  FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users can update own notifications" ON public.notifications
  FOR UPDATE TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Authenticated users can insert notifications" ON public.notifications
  FOR INSERT TO authenticated
  WITH CHECK (true);

CREATE POLICY "Users can delete own notifications" ON public.notifications
  FOR DELETE TO authenticated
  USING (auth.uid() = user_id);

-- 2. Create profile_views analytics table
CREATE TABLE IF NOT EXISTS public.profile_views (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  target_id UUID NOT NULL,               -- Contractor or Supplier profile UUID
  target_type TEXT NOT NULL DEFAULT 'contractor', -- 'contractor' or 'supplier'
  target_user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  viewer_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  viewer_name TEXT DEFAULT 'Anonymous Visitor',
  viewer_role TEXT DEFAULT 'visitor',    -- 'homeowner', 'contractor', 'supplier', 'visitor'
  viewer_location TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.profile_views ENABLE ROW LEVEL SECURITY;

-- Drop existing policies if any
DROP POLICY IF EXISTS "Anyone can insert profile views" ON public.profile_views;
DROP POLICY IF EXISTS "Profile owners can read their views" ON public.profile_views;

-- Create policies for profile_views
CREATE POLICY "Anyone can insert profile views" ON public.profile_views
  FOR INSERT
  WITH CHECK (true);

CREATE POLICY "Profile owners can read their views" ON public.profile_views
  FOR SELECT
  USING (
    target_user_id = auth.uid()
    OR target_id IN (SELECT id FROM public.contractor_profiles WHERE user_id = auth.uid())
    OR target_id IN (SELECT id FROM public.supplier_profiles WHERE user_id = auth.uid())
    OR auth.uid() = viewer_id
  );

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_notifications_user_id ON public.notifications(user_id);
CREATE INDEX IF NOT EXISTS idx_notifications_created_at ON public.notifications(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_profile_views_target_id ON public.profile_views(target_id);
CREATE INDEX IF NOT EXISTS idx_profile_views_target_user_id ON public.profile_views(target_user_id);
CREATE INDEX IF NOT EXISTS idx_profile_views_created_at ON public.profile_views(created_at DESC);
