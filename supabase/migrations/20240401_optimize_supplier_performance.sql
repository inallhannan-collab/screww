-- Optimization: Add indices for supplier components
-- Run this in your Supabase SQL Editor

-- 1. Add indices for supplier_id to speed up material and request queries
CREATE INDEX IF NOT EXISTS idx_supplier_materials_supplier_id ON public.supplier_materials(supplier_id);
CREATE INDEX IF NOT EXISTS idx_supplier_requests_supplier_id ON public.supplier_requests(supplier_id);

-- 2. Add index on created_at for better sorting performance
CREATE INDEX IF NOT EXISTS idx_supplier_materials_created_at ON public.supplier_materials(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_supplier_requests_created_at ON public.supplier_requests(created_at DESC);

-- 3. Optimization: Improve RLS performance by using a more direct check
-- (This reduces subquery overhead during row-by-row checks)

-- For supplier_materials
DROP POLICY IF EXISTS "Suppliers can manage their own materials" ON public.supplier_materials;
CREATE POLICY "Suppliers can manage their own materials"
    ON public.supplier_materials
    FOR ALL
    TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.supplier_profiles 
            WHERE id = supplier_materials.supplier_id AND user_id = auth.uid()
        )
    );

-- For supplier_requests
DROP POLICY IF EXISTS "Suppliers can view their own requests" ON public.supplier_requests;
CREATE POLICY "Suppliers can view their own requests"
    ON public.supplier_requests
    FOR SELECT
    TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.supplier_profiles 
            WHERE id = supplier_requests.supplier_id AND user_id = auth.uid()
        )
    );

DROP POLICY IF EXISTS "Suppliers can update their own requests" ON public.supplier_requests;
CREATE POLICY "Suppliers can update their own requests"
    ON public.supplier_requests
    FOR UPDATE
    TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.supplier_profiles 
            WHERE id = supplier_requests.supplier_id AND user_id = auth.uid()
        )
    );
