-- FIX: Contractor Visibility for Logged-in Homeowners
-- Run this in your Supabase SQL Editor

-- 1. Update Contractor Profiles Policies
-- Allow anyone (anon or authenticated) to see approved contractors
DROP POLICY IF EXISTS "Public can read contractor profiles" ON public.contractor_profiles;
CREATE POLICY "Anyone can read approved contractor profiles" 
ON public.contractor_profiles 
FOR SELECT 
USING (approval_status = 'approved' OR auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));

-- 2. Update Basic Profiles Policies
-- Allow homeowners to see the names/phones of contractors
DROP POLICY IF EXISTS "Public can read profiles" ON public.profiles;
CREATE POLICY "Anyone can read basic profiles" 
ON public.profiles 
FOR SELECT 
USING (
  id = auth.uid() OR 
  public.has_role(auth.uid(), 'admin') OR 
  id IN (SELECT user_id FROM public.contractor_profiles WHERE approval_status = 'approved')
);

-- 3. Update Portfolio Policies
DROP POLICY IF EXISTS "Public can read portfolio" ON public.contractor_portfolio;
CREATE POLICY "Anyone can read contractor portfolios" 
ON public.contractor_portfolio 
FOR SELECT 
USING (
  contractor_id IN (SELECT id FROM public.contractor_profiles WHERE approval_status = 'approved') OR
  contractor_id IN (SELECT id FROM public.contractor_profiles WHERE user_id = auth.uid()) OR
  public.has_role(auth.uid(), 'admin')
);

-- 4. Update Trust Score Policies
DROP POLICY IF EXISTS "Public can read trust scores" ON public.trust_score_components;
CREATE POLICY "Anyone can read trust scores" 
ON public.trust_score_components 
FOR SELECT 
USING (true);
