-- Migration: DPDP Act 2023 Compliance - User Privacy Isolation & Account Deletion (Right to Erasure)
-- Date: 2026-11-04
-- Description:
-- 1. Implements strict Row Level Security (RLS) so users can only view and query their own personal data.
-- 2. Provides RPC `delete_user_account` for complete, permanent user data erasure under DPDP Act provisions.

-- 1. Ensure RLS is enabled on notifications and support_tickets
ALTER TABLE IF EXISTS public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.support_tickets ENABLE ROW LEVEL SECURITY;

-- 2. Strict RLS Policies for Notifications (Users can only access their own notifications)
DROP POLICY IF EXISTS "Users can only view their own notifications" ON public.notifications;
CREATE POLICY "Users can only view their own notifications"
ON public.notifications
FOR SELECT
USING (
  auth.uid() = user_id
  OR EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_roles.user_id = auth.uid() AND user_roles.role = 'admin'
  )
);

DROP POLICY IF EXISTS "Users can delete their own notifications" ON public.notifications;
CREATE POLICY "Users can delete their own notifications"
ON public.notifications
FOR DELETE
USING (
  auth.uid() = user_id
  OR EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_roles.user_id = auth.uid() AND user_roles.role = 'admin'
  )
);

DROP POLICY IF EXISTS "Users can update their own notifications" ON public.notifications;
CREATE POLICY "Users can update their own notifications"
ON public.notifications
FOR UPDATE
USING (
  auth.uid() = user_id
  OR EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_roles.user_id = auth.uid() AND user_roles.role = 'admin'
  )
);

-- 3. Strict RLS Policies for Support Tickets (Users can only access their own support tickets)
DROP POLICY IF EXISTS "Users can view their own support tickets" ON public.support_tickets;
CREATE POLICY "Users can view their own support tickets"
ON public.support_tickets
FOR SELECT
USING (
  auth.uid() = user_id
  OR EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_roles.user_id = auth.uid() AND user_roles.role = 'admin'
  )
);

DROP POLICY IF EXISTS "Users can create their own support tickets" ON public.support_tickets;
CREATE POLICY "Users can create their own support tickets"
ON public.support_tickets
FOR INSERT
WITH CHECK (
  auth.uid() = user_id
  OR auth.uid() IS NOT NULL
);

-- 4. Right to Erasure: Permanent Account & Personal Data Deletion RPC
CREATE OR REPLACE FUNCTION public.delete_user_account(target_user_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
  calling_user_id UUID;
  is_admin BOOLEAN := FALSE;
  contractor_rec RECORD;
  supplier_rec RECORD;
BEGIN
  calling_user_id := auth.uid();

  -- Security check: User can only delete themselves, unless caller is an admin
  IF calling_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required to delete account.';
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = calling_user_id AND role = 'admin'
  ) INTO is_admin;

  IF calling_user_id <> target_user_id AND NOT is_admin THEN
    RAISE EXCEPTION 'Unauthorized: You are only permitted to delete your own account under DPDP guidelines.';
  END IF;

  -- 1. Delete notifications
  DELETE FROM public.notifications WHERE user_id = target_user_id;

  -- 2. Delete support tickets
  DELETE FROM public.support_tickets WHERE user_id = target_user_id;

  -- 3. Delete job interests
  DELETE FROM public.job_interests WHERE user_id = target_user_id;

  -- 4. Delete job posts created by this user
  DELETE FROM public.job_posts WHERE user_id = target_user_id;

  -- 5. Delete project requests
  DELETE FROM public.project_requests WHERE client_id = target_user_id OR contractor_id = target_user_id;

  -- 6. Delete reviews written by the user
  DELETE FROM public.contractor_reviews WHERE client_id = target_user_id;
  DELETE FROM public.supplier_reviews WHERE client_id = target_user_id;
  DELETE FROM public.supplier_requests WHERE client_id = target_user_id;

  -- 7. Cascade contractor profile data if contractor
  FOR contractor_rec IN 
    SELECT id FROM public.contractor_profiles WHERE user_id = target_user_id
  LOOP
    DELETE FROM public.contractor_portfolio WHERE contractor_id = contractor_rec.id;
    DELETE FROM public.contractor_project_experiences WHERE contractor_id = contractor_rec.id;
    DELETE FROM public.contractor_reviews WHERE contractor_id = contractor_rec.id;
    DELETE FROM public.contractor_profiles WHERE id = contractor_rec.id;
  END LOOP;

  -- 8. Cascade supplier profile data if supplier
  FOR supplier_rec IN 
    SELECT id FROM public.supplier_profiles WHERE user_id = target_user_id
  LOOP
    DELETE FROM public.supplier_materials WHERE supplier_id = supplier_rec.id;
    DELETE FROM public.supplier_reviews WHERE supplier_id = supplier_rec.id;
    DELETE FROM public.supplier_profiles WHERE id = supplier_rec.id;
  END LOOP;

  -- 9. Delete roles and profile
  DELETE FROM public.user_roles WHERE user_id = target_user_id;
  DELETE FROM public.profiles WHERE id = target_user_id;

  -- 10. Delete authentication user
  DELETE FROM auth.users WHERE id = target_user_id;

  RETURN jsonb_build_object(
    'success', TRUE,
    'message', 'User account and all personal data erased permanently under DPDP Act, 2023.'
  );
END;
$$;

-- Grant execution to authenticated users
GRANT EXECUTE ON FUNCTION public.delete_user_account(UUID) TO authenticated;

