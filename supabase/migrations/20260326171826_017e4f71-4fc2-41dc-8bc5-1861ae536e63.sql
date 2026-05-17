
-- Add approval_status to contractor_profiles
ALTER TABLE public.contractor_profiles
  ADD COLUMN IF NOT EXISTS approval_status text NOT NULL DEFAULT 'pending';

-- Add is_blocked and is_suspicious to profiles
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS is_blocked boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS is_suspicious boolean NOT NULL DEFAULT false;

-- Create suspicious activity log table
CREATE TABLE IF NOT EXISTS public.suspicious_activity_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  activity_type text NOT NULL,
  description text,
  ip_address text,
  resolved boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.suspicious_activity_log ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admin can read suspicious activity"
  ON public.suspicious_activity_log
  FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "System can insert suspicious activity"
  ON public.suspicious_activity_log
  FOR INSERT TO authenticated
  WITH CHECK (true);

-- Admin policies for profiles
CREATE POLICY "Admin can read all profiles"
  ON public.profiles
  FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admin can update profiles"
  ON public.profiles
  FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

-- Admin policies for contractor_profiles
CREATE POLICY "Admin can read all contractor profiles"
  ON public.contractor_profiles
  FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admin can update contractor profiles"
  ON public.contractor_profiles
  FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

-- Admin policies for user_roles
CREATE POLICY "Admin can read all roles"
  ON public.user_roles
  FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));
