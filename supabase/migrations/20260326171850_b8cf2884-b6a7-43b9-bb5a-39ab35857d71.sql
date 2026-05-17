
-- Tighten the suspicious activity insert policy - only allow service role or admin
DROP POLICY IF EXISTS "System can insert suspicious activity" ON public.suspicious_activity_log;

CREATE POLICY "Authenticated can insert suspicious activity"
  ON public.suspicious_activity_log
  FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));

-- Admin can update suspicious activity (resolve flags)
CREATE POLICY "Admin can update suspicious activity"
  ON public.suspicious_activity_log
  FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));
