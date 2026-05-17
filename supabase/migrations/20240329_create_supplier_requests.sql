-- Create supplier_requests table
CREATE TABLE IF NOT EXISTS public.supplier_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    supplier_id UUID NOT NULL REFERENCES public.supplier_profiles(id) ON DELETE CASCADE,
    customer_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    customer_name TEXT,
    customer_email TEXT,
    customer_phone TEXT,
    type TEXT NOT NULL, -- 'bulk_quote', 'inquiry'
    status TEXT DEFAULT 'pending', -- 'pending', 'responded', 'completed'
    message TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- Enable RLS
ALTER TABLE public.supplier_requests ENABLE ROW LEVEL SECURITY;

-- Policies
CREATE POLICY "Suppliers can view their own requests"
    ON public.supplier_requests
    FOR SELECT
    USING (supplier_id IN (
        SELECT id FROM public.supplier_profiles WHERE user_id = auth.uid()
    ));

CREATE POLICY "Suppliers can update their own requests"
    ON public.supplier_requests
    FOR UPDATE
    USING (supplier_id IN (
        SELECT id FROM public.supplier_profiles WHERE user_id = auth.uid()
    ));

CREATE POLICY "Anyone can insert a request"
    ON public.supplier_requests
    FOR INSERT
    WITH CHECK (true);

-- Trigger for updated_at
CREATE TRIGGER update_supplier_requests_updated_at
    BEFORE UPDATE ON public.supplier_requests
    FOR EACH ROW
    EXECUTE PROCEDURE update_updated_at_column();
