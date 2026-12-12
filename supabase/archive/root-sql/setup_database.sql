-- User roles enum
CREATE TYPE public.app_role AS ENUM ('homeowner', 'contractor', 'admin');

-- User roles table
CREATE TABLE public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  role app_role NOT NULL,
  UNIQUE (user_id, role)
);
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can read own role" ON public.user_roles
  FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own role" ON public.user_roles
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Admin can read all roles"
  ON public.user_roles
  FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

-- Security definer function for role checks
CREATE OR REPLACE FUNCTION public.has_role(_user_id UUID, _role app_role)
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role
  )
$$;

-- Profiles table
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL DEFAULT '',
  phone TEXT DEFAULT '',
  email TEXT DEFAULT '',
  location TEXT DEFAULT '',
  avatar_url TEXT DEFAULT '',
  budget_range TEXT DEFAULT '',
  project_type TEXT DEFAULT '',
  is_blocked boolean NOT NULL DEFAULT false,
  is_suspicious boolean NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can read own profile" ON public.profiles FOR SELECT TO authenticated USING (auth.uid() = id);
CREATE POLICY "Users can update own profile" ON public.profiles FOR UPDATE TO authenticated USING (auth.uid() = id);
CREATE POLICY "Users can insert own profile" ON public.profiles FOR INSERT TO authenticated WITH CHECK (auth.uid() = id);
CREATE POLICY "Public can read profiles" ON public.profiles FOR SELECT TO anon USING (true);
CREATE POLICY "Admin can read all profiles" ON public.profiles FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admin can update profiles" ON public.profiles FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), 'admin'));

-- Contractor categories enum
CREATE TYPE public.contractor_category AS ENUM (
  'mason', 'carpenter', 'painter', 'electrician', 'plumber',
  'interior_designer', 'architect', 'welder', 'tiler', 'roofer', 'general'
);

-- Contractor profiles
CREATE TABLE public.contractor_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL UNIQUE,
  business_name TEXT NOT NULL DEFAULT '',
  approval_status text NOT NULL DEFAULT 'pending',
  category contractor_category NOT NULL DEFAULT 'general',
  years_experience INTEGER DEFAULT 0,
  areas_served TEXT[] DEFAULT '{}',
  pricing_min NUMERIC DEFAULT 0,
  pricing_max NUMERIC DEFAULT 0,
  bio TEXT DEFAULT '',
  govt_id_url TEXT DEFAULT '',
  business_registration_url TEXT DEFAULT '',
  reference_contacts JSONB DEFAULT '[]',
  verification_level INTEGER DEFAULT 1,
  trust_score NUMERIC DEFAULT 0,
  is_verified BOOLEAN DEFAULT false,
  onboarding_completed BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.contractor_profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Contractors can manage own profile" ON public.contractor_profiles
  FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Public can read contractor profiles" ON public.contractor_profiles
  FOR SELECT TO anon USING (true);
CREATE POLICY "Admin can read all contractor profiles" ON public.contractor_profiles
  FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admin can update contractor profiles" ON public.contractor_profiles
  FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), 'admin'));

-- Portfolio items
CREATE TABLE public.contractor_portfolio (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  contractor_id UUID REFERENCES public.contractor_profiles(id) ON DELETE CASCADE NOT NULL,
  title TEXT NOT NULL DEFAULT '',
  description TEXT DEFAULT '',
  image_url TEXT NOT NULL,
  is_before BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.contractor_portfolio ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Contractors can manage own portfolio" ON public.contractor_portfolio
  FOR ALL TO authenticated
  USING (contractor_id IN (SELECT id FROM public.contractor_profiles WHERE user_id = auth.uid()))
  WITH CHECK (contractor_id IN (SELECT id FROM public.contractor_profiles WHERE user_id = auth.uid()));
CREATE POLICY "Public can read portfolio" ON public.contractor_portfolio FOR SELECT TO anon USING (true);

-- Trust score components
CREATE TABLE public.trust_score_components (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  contractor_id UUID REFERENCES public.contractor_profiles(id) ON DELETE CASCADE NOT NULL UNIQUE,
  identity_verification NUMERIC DEFAULT 0,
  portfolio_quality NUMERIC DEFAULT 0,
  customer_reviews NUMERIC DEFAULT 0,
  on_time_completion NUMERIC DEFAULT 0,
  response_time NUMERIC DEFAULT 0,
  dispute_penalty NUMERIC DEFAULT 0,
  calculated_score NUMERIC DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.trust_score_components ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public can read trust scores" ON public.trust_score_components FOR SELECT USING (true);
CREATE POLICY "System can manage trust scores" ON public.trust_score_components
  FOR ALL TO authenticated
  USING (contractor_id IN (SELECT id FROM public.contractor_profiles WHERE user_id = auth.uid()))
  WITH CHECK (contractor_id IN (SELECT id FROM public.contractor_profiles WHERE user_id = auth.uid()));

-- Suspicious activity log table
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

CREATE POLICY "Admin can read suspicious activity" ON public.suspicious_activity_log
  FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Authenticated can insert suspicious activity" ON public.suspicious_activity_log
  FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admin can update suspicious activity" ON public.suspicious_activity_log
  FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), 'admin'));

-- Project Requests Table
CREATE TABLE public.project_requests (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    homeowner_id UUID REFERENCES public.profiles(id) NOT NULL,
    contractor_id UUID REFERENCES public.contractor_profiles(id) NOT NULL,
    title TEXT NOT NULL,
    description TEXT,
    status TEXT NOT NULL CHECK (status IN ('pending', 'accepted', 'rejected', 'in_progress', 'completed', 'completion_requested', 'concern_raised')),
    price_estimate NUMERIC,
    start_date TIMESTAMPTZ,
    end_date TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);
ALTER TABLE public.project_requests ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own requests" ON public.project_requests
    FOR SELECT USING (auth.uid() = homeowner_id OR auth.uid() IN (SELECT user_id FROM public.contractor_profiles WHERE id = contractor_id));
CREATE POLICY "Homeowners can insert requests" ON public.project_requests
    FOR INSERT WITH CHECK (auth.uid() = homeowner_id);
CREATE POLICY "Contractors and homeowners can update requests" ON public.project_requests
    FOR UPDATE USING (auth.uid() = homeowner_id OR auth.uid() IN (SELECT user_id FROM public.contractor_profiles WHERE id = contractor_id));

-- Auto-create profile on signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name)
  VALUES (NEW.id, NEW.email, COALESCE(NEW.raw_user_meta_data->>'full_name', ''));
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Storage bucket for uploads
INSERT INTO storage.buckets (id, name, public) VALUES ('contractor-uploads', 'contractor-uploads', true) ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Authenticated users can upload" ON storage.objects
  FOR INSERT TO authenticated WITH CHECK (bucket_id = 'contractor-uploads');
CREATE POLICY "Public can read uploads" ON storage.objects
  FOR SELECT USING (bucket_id = 'contractor-uploads');
CREATE POLICY "Users can delete own uploads" ON storage.objects
  FOR DELETE TO authenticated USING (bucket_id = 'contractor-uploads' AND (storage.foldername(name))[1] = auth.uid()::text);
