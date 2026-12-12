-- 1. Add 'supplier' to app_role enum
ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'supplier';

-- 2. Create supplier_profiles table
CREATE TABLE IF NOT EXISTS public.supplier_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL UNIQUE,
  business_name TEXT NOT NULL DEFAULT '',
  approval_status text NOT NULL DEFAULT 'pending',
  phone TEXT DEFAULT '',
  location TEXT DEFAULT '',
  verification_docs_url TEXT DEFAULT '',
  is_verified BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.supplier_profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Suppliers can manage own profile" ON public.supplier_profiles;
CREATE POLICY "Suppliers can manage own profile" ON public.supplier_profiles
  FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Public can read approved supplier profiles" ON public.supplier_profiles;
CREATE POLICY "Public can read approved supplier profiles" ON public.supplier_profiles
  FOR SELECT USING (approval_status = 'approved');

DROP POLICY IF EXISTS "Admin can completely manage supplier profiles" ON public.supplier_profiles;
CREATE POLICY "Admin can completely manage supplier profiles" ON public.supplier_profiles
  FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'admin'));

-- 3. Create supplier_products table
CREATE TABLE IF NOT EXISTS public.supplier_products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  supplier_id UUID REFERENCES public.supplier_profiles(id) ON DELETE CASCADE NOT NULL,
  name TEXT NOT NULL,
  description TEXT DEFAULT '',
  category TEXT NOT NULL,
  price NUMERIC NOT NULL DEFAULT 0,
  unit TEXT NOT NULL DEFAULT 'unit',
  in_stock BOOLEAN DEFAULT true,
  image_url TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.supplier_products ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Suppliers can manage own products" ON public.supplier_products;
CREATE POLICY "Suppliers can manage own products" ON public.supplier_products
  FOR ALL TO authenticated
  USING (supplier_id IN (SELECT id FROM public.supplier_profiles WHERE user_id = auth.uid()))
  WITH CHECK (supplier_id IN (SELECT id FROM public.supplier_profiles WHERE user_id = auth.uid()));

DROP POLICY IF EXISTS "Public can read approved products" ON public.supplier_products;
CREATE POLICY "Public can read approved products" ON public.supplier_products
  FOR SELECT 
  USING (supplier_id IN (SELECT id FROM public.supplier_profiles WHERE approval_status = 'approved'));

-- 4. Create supplier_orders tracking table
CREATE TABLE IF NOT EXISTS public.supplier_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  supplier_id UUID REFERENCES public.supplier_profiles(id) ON DELETE CASCADE NOT NULL,
  customer_id UUID REFERENCES public.profiles(id) NOT NULL,
  product_id UUID REFERENCES public.supplier_products(id) ON DELETE CASCADE NOT NULL,
  quantity NUMERIC NOT NULL DEFAULT 1,
  total_price NUMERIC NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending', 'accepted', 'rejected', 'fulfilled')),
  delivery_address TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.supplier_orders ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view their own orders" ON public.supplier_orders;
CREATE POLICY "Users can view their own orders" ON public.supplier_orders
  FOR SELECT USING (auth.uid() = customer_id OR auth.uid() IN (SELECT user_id FROM public.supplier_profiles WHERE id = supplier_id));

DROP POLICY IF EXISTS "Customers can insert orders" ON public.supplier_orders;
CREATE POLICY "Customers can insert orders" ON public.supplier_orders
  FOR INSERT WITH CHECK (auth.uid() = customer_id);

DROP POLICY IF EXISTS "Suppliers and customers can update orders" ON public.supplier_orders;
CREATE POLICY "Suppliers and customers can update orders" ON public.supplier_orders
  FOR UPDATE USING (auth.uid() = customer_id OR auth.uid() IN (SELECT user_id FROM public.supplier_profiles WHERE id = supplier_id));
