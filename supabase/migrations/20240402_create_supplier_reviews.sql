-- Create supplier_reviews table
CREATE TABLE IF NOT EXISTS public.supplier_reviews (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    supplier_request_id UUID REFERENCES public.supplier_requests(id) ON DELETE CASCADE,
    supplier_id UUID REFERENCES public.supplier_profiles(id) ON DELETE CASCADE,
    homeowner_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
    rating INTEGER CHECK (rating >= 1 AND rating <= 5) NOT NULL,
    feedback TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL,
    UNIQUE(supplier_request_id)
);

-- Enable RLS
ALTER TABLE public.supplier_reviews ENABLE ROW LEVEL SECURITY;

-- Policies
CREATE POLICY "Anyone can read supplier reviews"
    ON public.supplier_reviews
    FOR SELECT
    USING (true);

CREATE POLICY "Homeowners can insert reviews for their material inquiries"
    ON public.supplier_reviews
    FOR INSERT
    WITH CHECK (auth.uid() = homeowner_id);

CREATE POLICY "Homeowners can update their own supplier reviews"
    ON public.supplier_reviews
    FOR UPDATE
    USING (auth.uid() = homeowner_id);
