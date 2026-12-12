-- Add RLS policy for customers to view their own material inquiries
DO $$ 
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies 
        WHERE tablename = 'supplier_requests' 
        AND policyname = 'Customers can view their own requests'
    ) THEN
        CREATE POLICY "Customers can view their own requests"
            ON public.supplier_requests
            FOR SELECT
            USING (customer_id = auth.uid());
    END IF;
END $$;
