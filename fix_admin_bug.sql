DROP POLICY IF EXISTS "Admin can read all roles" ON public.user_roles;
CREATE POLICY "Admin can read all roles"
  ON public.user_roles
  FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));
