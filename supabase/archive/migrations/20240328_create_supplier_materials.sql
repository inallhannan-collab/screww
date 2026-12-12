-- Create supplier_materials table
CREATE TABLE IF NOT EXISTS public.supplier_materials (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    supplier_id UUID NOT NULL REFERENCES public.supplier_profiles(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    is_out_of_stock BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- Enable RLS
ALTER TABLE public.supplier_materials ENABLE ROW LEVEL SECURITY;

-- Policies
CREATE POLICY "Suppliers can manage their own materials"
    ON public.supplier_materials
    FOR ALL
    USING (supplier_id IN (
        SELECT id FROM public.supplier_profiles WHERE user_id = auth.uid()
    ))
    WITH CHECK (supplier_id IN (
        SELECT id FROM public.supplier_profiles WHERE user_id = auth.uid()
    ));

CREATE POLICY "Anyone can view supplier materials"
    ON public.supplier_materials
    FOR SELECT
    USING (true);

-- Trigger for updated_at
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$ language 'plpgsql';

CREATE TRIGGER update_supplier_materials_updated_at
    BEFORE UPDATE ON public.supplier_materials
    FOR EACH ROW
    EXECUTE PROCEDURE update_updated_at_column();
