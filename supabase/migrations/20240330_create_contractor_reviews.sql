-- Create contractor_reviews table
-- DROP TABLE IF EXISTS public.contractor_reviews; -- Uncomment if you need to re-run

CREATE TABLE public.contractor_reviews (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_request_id UUID REFERENCES public.project_requests(id) ON DELETE CASCADE,
    contractor_id UUID REFERENCES public.contractor_profiles(id) ON DELETE CASCADE,
    homeowner_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
    rating INTEGER CHECK (rating >= 1 AND rating <= 5) NOT NULL,
    feedback TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL,
    UNIQUE(project_request_id)
);

-- RLS Policies
ALTER TABLE public.contractor_reviews ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can read reviews"
    ON public.contractor_reviews
    FOR SELECT
    USING (true);

CREATE POLICY "Homeowners can insert reviews for their projects"
    ON public.contractor_reviews
    FOR INSERT
    WITH CHECK (auth.uid() = homeowner_id);

CREATE POLICY "Homeowners can update their own reviews"
    ON public.contractor_reviews
    FOR UPDATE
    USING (auth.uid() = homeowner_id);
