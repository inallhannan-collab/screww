-- Expand project_requests status check constraint to include completion_requested and concern_raised
ALTER TABLE public.project_requests 
DROP CONSTRAINT IF EXISTS project_requests_status_check;

ALTER TABLE public.project_requests 
ADD CONSTRAINT project_requests_status_check 
CHECK (status IN ('pending', 'accepted', 'rejected', 'in_progress', 'completed', 'completion_requested', 'concern_raised'));
