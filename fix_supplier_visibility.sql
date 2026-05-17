-- FIX: Supplier Visibility for Logged-in Homeowners
-- Run this in your Supabase SQL Editor

-- 1. Ensure the foreign key exists for joining
ALTER TABLE public.supplier_profiles 
DROP CONSTRAINT IF EXISTS supplier_profiles_user_id_fkey;

ALTER TABLE public.supplier_profiles 
ADD CONSTRAINT supplier_profiles_user_id_fkey 
FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

-- 2. Update Supplier Profiles Policies
-- Allow anyone (anon or authenticated) to see approved suppliers
DROP POLICY IF EXISTS "Public can read approved supplier profiles" ON public.supplier_profiles;
CREATE POLICY "Public can read approved supplier profiles" 
ON public.supplier_profiles 
FOR SELECT 
USING (approval_status = 'approved' OR auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));

-- 3. Update Supplier Products Policies
DROP POLICY IF EXISTS "Public can read approved products" ON public.supplier_products;
CREATE POLICY "Public can read approved products" ON public.supplier_products
FOR SELECT 
USING (
  supplier_id IN (SELECT id FROM public.supplier_profiles WHERE approval_status = 'approved') OR
  supplier_id IN (SELECT id FROM public.supplier_profiles WHERE user_id = auth.uid()) OR
  public.has_role(auth.uid(), 'admin')
);
