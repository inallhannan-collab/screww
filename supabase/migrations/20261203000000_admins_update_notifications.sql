-- Admins already read and delete any notification; the support/bug-report admin
-- flows also update the copy stored in the submitter's notifications.
DROP POLICY IF EXISTS "notifications: admins update" ON public.notifications;
CREATE POLICY "notifications: admins update"
  ON public.notifications FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));
