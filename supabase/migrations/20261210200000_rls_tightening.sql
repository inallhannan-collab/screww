-- Phase 3: tighter data access (idempotent).
--
-- 1. job_interests: no PUBLIC grant; homeowner phone shared only after the homeowner ACCEPTS
--    (it used to be shared the moment a contractor clicked "interested", which let one account
--    collect every homeowner's number). Contractors only; 40 interests a day.
-- 2. create_notification: in-app links only, capped sizes, per-sender rate limits.
-- 3. project_requests: server-side rules (who may confirm completion, approval markers,
--    immutable parties).
-- 4. public_profiles: a real table kept in sync by a trigger, replacing the SECURITY DEFINER
--    view the Security Advisor flags.

-- 1. job_interests ------------------------------------------------------------------------------
REVOKE ALL ON public.job_interests FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, DELETE ON public.job_interests TO authenticated;
GRANT ALL ON public.job_interests TO service_role;

ALTER TABLE public.job_interests ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'pending';
ALTER TABLE public.job_interests ADD COLUMN IF NOT EXISTS responded_at timestamptz;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'job_interests_status_check' AND conrelid = 'public.job_interests'::regclass
  ) THEN
    ALTER TABLE public.job_interests
      ADD CONSTRAINT job_interests_status_check CHECK (status IN ('pending', 'accepted', 'declined'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS job_interests_contractor_created_idx
  ON public.job_interests (contractor_id, created_at DESC);

-- Interests the homeowner already accepted through a project request keep their access.
UPDATE public.job_interests ji
SET status = 'accepted', responded_at = COALESCE(ji.responded_at, pr.updated_at)
FROM public.job_posts j, public.contractor_profiles cp, public.project_requests pr
WHERE ji.status = 'pending'
  AND j.id = ji.job_id
  AND cp.user_id = ji.contractor_id
  AND pr.contractor_id = cp.id
  AND pr.homeowner_id = COALESCE(j.homeowner_id, j.user_id)
  AND pr.title = j.title
  AND pr.status IN ('accepted', 'in_progress', 'completion_requested', 'concern_raised', 'completed');

DROP POLICY IF EXISTS "job_interests: contractor expresses interest" ON public.job_interests;
CREATE POLICY "job_interests: contractor expresses interest" ON public.job_interests
  FOR INSERT TO authenticated
  WITH CHECK (
    contractor_id = (SELECT auth.uid())
    AND status = 'pending'
    AND responded_at IS NULL
    AND (public.has_role((SELECT auth.uid()), 'contractor') OR public.has_role((SELECT auth.uid()), 'supplier'))
    AND EXISTS (
      SELECT 1 FROM public.job_posts j
      WHERE j.id = job_interests.job_id
        AND COALESCE(j.status, 'open') = 'open'
        AND COALESCE(j.homeowner_id, j.user_id) IS DISTINCT FROM (SELECT auth.uid())
    )
  );

-- Daily cap and message length. Runs as the caller (reads only the caller's own rows).
CREATE OR REPLACE FUNCTION public.job_interests_before_insert()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  n integer;
BEGIN
  NEW.message := left(COALESCE(NEW.message, ''), 2000);
  -- Only a contractor's own clicks count (not service role, admins, or a homeowner accepting).
  IF auth.uid() IS NULL OR auth.uid() <> NEW.contractor_id THEN
    RETURN NEW;
  END IF;
  SELECT count(*) INTO n
  FROM public.job_interests
  WHERE contractor_id = NEW.contractor_id AND created_at > now() - interval '24 hours';
  IF n >= 40 THEN
    RAISE EXCEPTION 'You can show interest in up to 40 projects a day. Please try again tomorrow.'
      USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.job_interests_before_insert() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS job_interests_before_insert ON public.job_interests;
CREATE TRIGGER job_interests_before_insert
  BEFORE INSERT ON public.job_interests
  FOR EACH ROW EXECUTE FUNCTION public.job_interests_before_insert();

-- The job owner accepts or declines a contractor. Accepting someone who never clicked
-- "interested" (e.g. found on their profile) creates the interest row.
CREATE OR REPLACE FUNCTION public.respond_to_job_interest(_job_id uuid, _contractor_id uuid, _accept boolean)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  caller uuid := auth.uid();
  new_status text := CASE WHEN _accept THEN 'accepted' ELSE 'declined' END;
BEGIN
  IF caller IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;
  IF _job_id IS NULL OR _contractor_id IS NULL OR _accept IS NULL THEN
    RAISE EXCEPTION 'Missing arguments' USING ERRCODE = '22023';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.job_posts j
    WHERE j.id = _job_id AND (j.homeowner_id = caller OR j.user_id = caller)
  ) AND NOT public.has_role(caller, 'admin') THEN
    RAISE EXCEPTION 'Only the project owner can respond' USING ERRCODE = '42501';
  END IF;

  UPDATE public.job_interests
  SET status = new_status, responded_at = now()
  WHERE job_id = _job_id AND contractor_id = _contractor_id;

  IF NOT FOUND THEN
    IF NOT _accept THEN
      RETURN NULL;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.contractor_profiles WHERE user_id = _contractor_id)
       AND NOT EXISTS (SELECT 1 FROM public.supplier_profiles WHERE user_id = _contractor_id) THEN
      RAISE EXCEPTION 'Unknown professional' USING ERRCODE = '22023';
    END IF;
    INSERT INTO public.job_interests (job_id, contractor_id, status, responded_at)
    VALUES (_job_id, _contractor_id, 'accepted', now())
    ON CONFLICT (job_id, contractor_id) DO UPDATE SET status = 'accepted', responded_at = now();
  END IF;
  RETURN new_status;
END;
$$;
REVOKE ALL ON FUNCTION public.respond_to_job_interest(uuid, uuid, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.respond_to_job_interest(uuid, uuid, boolean) TO authenticated;

-- Homeowner phone: owner, admin, or a contractor the owner ACCEPTED.
CREATE OR REPLACE FUNCTION public.get_job_contact(_job_id uuid)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT NULLIF(j.homeowner_phone, '')
  FROM public.job_posts j
  WHERE j.id = _job_id
    AND auth.uid() IS NOT NULL
    AND (
      j.homeowner_id = auth.uid()
      OR j.user_id = auth.uid()
      OR public.has_role(auth.uid(), 'admin')
      OR EXISTS (
        SELECT 1 FROM public.job_interests ji
        WHERE ji.job_id = j.id AND ji.contractor_id = auth.uid() AND ji.status = 'accepted'
      )
    )
$$;
REVOKE ALL ON FUNCTION public.get_job_contact(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_job_contact(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.get_job_contacts(_job_ids uuid[])
RETURNS TABLE (job_id uuid, homeowner_phone text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT j.id, j.homeowner_phone
  FROM public.job_posts j
  WHERE j.id = ANY (_job_ids[1:200])
    AND auth.uid() IS NOT NULL
    AND COALESCE(j.homeowner_phone, '') <> ''
    AND (
      j.homeowner_id = auth.uid()
      OR j.user_id = auth.uid()
      OR public.has_role(auth.uid(), 'admin')
      OR EXISTS (
        SELECT 1 FROM public.job_interests ji
        WHERE ji.job_id = j.id AND ji.contractor_id = auth.uid() AND ji.status = 'accepted'
      )
    )
$$;
REVOKE ALL ON FUNCTION public.get_job_contacts(uuid[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_job_contacts(uuid[]) TO authenticated;

-- 2. create_notification ------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.create_notification(
  _target uuid,
  _type text,
  _title text,
  _message text,
  _link text DEFAULT '',
  _data jsonb DEFAULT '{}'::jsonb
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  caller uuid := auth.uid();
  target_user uuid;
  allowed boolean := false;
  new_id uuid;
  v_type text := lower(btrim(COALESCE(_type, '')));
  v_link text := btrim(COALESCE(_link, ''));
  v_data jsonb := CASE WHEN jsonb_typeof(_data) = 'object' THEN _data ELSE '{}'::jsonb END;
BEGIN
  IF caller IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  SELECT u.id INTO target_user FROM auth.users u WHERE u.id = _target;
  IF target_user IS NULL THEN
    SELECT cp.user_id INTO target_user FROM public.contractor_profiles cp WHERE cp.id = _target;
  END IF;
  IF target_user IS NULL THEN
    SELECT sp.user_id INTO target_user FROM public.supplier_profiles sp WHERE sp.id = _target;
  END IF;
  IF target_user IS NULL THEN
    RETURN NULL; -- unknown target: ignore (clients fan out to several id kinds)
  END IF;

  allowed :=
    target_user = caller
    OR public.has_role(caller, 'admin')
    -- professionals receive likes, comments, follows, views and leads from anyone signed in
    OR EXISTS (SELECT 1 FROM public.contractor_profiles WHERE user_id = target_user)
    OR EXISTS (SELECT 1 FROM public.supplier_profiles WHERE user_id = target_user)
    OR EXISTS (SELECT 1 FROM public.job_interests ji JOIN public.job_posts j ON j.id = ji.job_id
               WHERE (ji.contractor_id = caller AND (j.homeowner_id = target_user OR j.user_id = target_user))
                  OR (ji.contractor_id = target_user AND (j.homeowner_id = caller OR j.user_id = caller)))
    OR EXISTS (SELECT 1 FROM public.project_requests pr JOIN public.contractor_profiles cp ON cp.id = pr.contractor_id
               WHERE (pr.homeowner_id = caller AND cp.user_id = target_user)
                  OR (pr.homeowner_id = target_user AND cp.user_id = caller))
    OR EXISTS (SELECT 1 FROM public.supplier_requests sr JOIN public.supplier_profiles sp ON sp.id = sr.supplier_id
               WHERE (sr.customer_id = caller AND sp.user_id = target_user)
                  OR (sr.customer_id = target_user AND sp.user_id = caller));

  IF NOT allowed THEN
    RAISE EXCEPTION 'Not allowed to notify this user' USING ERRCODE = '42501';
  END IF;

  -- Spam brake: 300 notifications an hour per sender, 60 an hour to the same person.
  -- Over the limit the notification is dropped quietly; the like/comment itself still succeeds.
  IF target_user <> caller AND NOT public.has_role(caller, 'admin') THEN
    IF NOT public.auth_rate_limit_hit('notify:' || caller::text, 3600, 300)
       OR NOT public.auth_rate_limit_hit('notify:' || caller::text || ':' || target_user::text, 3600, 60) THEN
      RETURN NULL;
    END IF;
  END IF;

  IF v_type !~ '^[a-z0-9_]{1,40}$' THEN
    v_type := 'general';
  END IF;
  -- Links stay inside the app (a path such as /feed?post=...), never another site.
  IF v_link <> '' AND (
       left(v_link, 1) <> '/'
       OR left(v_link, 2) IN ('//', '/\')
       OR v_link ~ '[[:space:][:cntrl:]]'
       OR length(v_link) > 500
     ) THEN
    v_link := '';
  END IF;
  IF pg_column_size(v_data) > 8192 THEN
    v_data := '{}'::jsonb;
  END IF;

  INSERT INTO public.notifications (user_id, type, title, message, link, data, is_read)
  VALUES (
    target_user,
    v_type,
    left(COALESCE(_title, ''), 200),
    left(COALESCE(_message, ''), 2000),
    v_link,
    v_data || jsonb_build_object('sender_id', caller),
    false
  )
  RETURNING id INTO new_id;
  RETURN new_id;
END;
$$;
REVOKE ALL ON FUNCTION public.create_notification(uuid, text, text, text, text, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_notification(uuid, text, text, text, text, jsonb) TO authenticated, service_role;

-- 3. project_requests rules ---------------------------------------------------------------------
-- Approvals live in the description as markers. Each side may only add its own markers, only the
-- client may confirm completion, and the two parties never change.
CREATE OR REPLACE FUNCTION public.project_requests_guard()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  caller uuid := auth.uid();
  is_client boolean;
  is_pro boolean;
  m text;
  client_marks text[] := ARRAY['[APPROVED_BY_HOMEOWNER]', '[COMPLETION_CONFIRMED', '[CONCERN_RAISED', '[CANCELLED_BY_HOMEOWNER'];
  pro_marks text[] := ARRAY['[APPROVED_BY_CONTRACTOR]', '[COMPLETION_REQUESTED', '[CANCELLED_BY_CONTRACTOR'];
  old_desc text := '';
  new_desc text := COALESCE(NEW.description, '');
BEGIN
  -- Service role (no JWT) and admins are not restricted.
  IF caller IS NULL OR public.has_role(caller, 'admin') THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    old_desc := COALESCE(OLD.description, '');
    IF NEW.homeowner_id IS DISTINCT FROM OLD.homeowner_id
       OR NEW.contractor_id IS DISTINCT FROM OLD.contractor_id
       OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
      RAISE EXCEPTION 'The client, professional and creation date of a project cannot be changed'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  is_client := NEW.homeowner_id = caller;
  is_pro := EXISTS (SELECT 1 FROM public.contractor_profiles cp WHERE cp.id = NEW.contractor_id AND cp.user_id = caller);

  -- A professional's own offline project (both sides are the same person) is unrestricted.
  IF is_client AND is_pro THEN
    RETURN NEW;
  END IF;

  IF NOT is_client THEN
    FOREACH m IN ARRAY client_marks LOOP
      IF (length(new_desc) - length(replace(new_desc, m, ''))) > (length(old_desc) - length(replace(old_desc, m, ''))) THEN
        RAISE EXCEPTION 'Only the client can record this step' USING ERRCODE = '42501';
      END IF;
    END LOOP;
    IF TG_OP = 'UPDATE' THEN
      IF NEW.status = 'completed' AND OLD.status IS DISTINCT FROM 'completed' THEN
        RAISE EXCEPTION 'Only the client can confirm that a project is complete' USING ERRCODE = '42501';
      END IF;
      IF NEW.title IS DISTINCT FROM OLD.title
         OR NEW.customer_name IS DISTINCT FROM OLD.customer_name
         OR NEW.customer_email IS DISTINCT FROM OLD.customer_email
         OR NEW.customer_phone IS DISTINCT FROM OLD.customer_phone THEN
        RAISE EXCEPTION 'Only the client can change the project title or contact details' USING ERRCODE = '42501';
      END IF;
    END IF;
  END IF;

  IF NOT is_pro THEN
    FOREACH m IN ARRAY pro_marks LOOP
      IF (length(new_desc) - length(replace(new_desc, m, ''))) > (length(old_desc) - length(replace(old_desc, m, ''))) THEN
        RAISE EXCEPTION 'Only the professional can record this step' USING ERRCODE = '42501';
      END IF;
    END LOOP;
    IF TG_OP = 'INSERT' AND NEW.status NOT IN ('pending', 'accepted') THEN
      RAISE EXCEPTION 'A new request starts as pending or accepted' USING ERRCODE = '42501';
    END IF;
    IF TG_OP = 'UPDATE' AND NEW.status IN ('in_progress', 'completion_requested')
       AND NEW.status IS DISTINCT FROM OLD.status AND OLD.status NOT IN ('concern_raised', 'in_progress', 'completion_requested') THEN
      RAISE EXCEPTION 'Only the professional can start the work' USING ERRCODE = '42501';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.project_requests_guard() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS project_requests_guard ON public.project_requests;
CREATE TRIGGER project_requests_guard
  BEFORE INSERT OR UPDATE ON public.project_requests
  FOR EACH ROW EXECUTE FUNCTION public.project_requests_guard();

-- 4. public_profiles as a table -----------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_views WHERE schemaname = 'public' AND viewname = 'public_profiles') THEN
    DROP VIEW public.public_profiles;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.public_profiles (
  id uuid PRIMARY KEY REFERENCES public.profiles (id) ON DELETE CASCADE,
  full_name text NOT NULL DEFAULT '',
  avatar_url text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE public.public_profiles IS
  'Display-safe copy of profiles (no email/phone), kept in sync by sync_public_profile(). Read-only for clients.';

INSERT INTO public.public_profiles (id, full_name, avatar_url, created_at)
SELECT p.id, COALESCE(p.full_name, ''), COALESCE(p.avatar_url, ''), p.created_at
FROM public.profiles p
ON CONFLICT (id) DO UPDATE
  SET full_name = EXCLUDED.full_name, avatar_url = EXCLUDED.avatar_url;

ALTER TABLE public.public_profiles ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "public_profiles: anyone reads" ON public.public_profiles;
CREATE POLICY "public_profiles: anyone reads" ON public.public_profiles FOR SELECT TO anon, authenticated USING (true);
REVOKE ALL ON public.public_profiles FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.public_profiles TO anon, authenticated;
GRANT ALL ON public.public_profiles TO service_role;

CREATE OR REPLACE FUNCTION public.sync_public_profile()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  -- Fires only from the profiles trigger; there is no caller input beyond the row itself.
  INSERT INTO public.public_profiles (id, full_name, avatar_url, created_at)
  VALUES (NEW.id, COALESCE(NEW.full_name, ''), COALESCE(NEW.avatar_url, ''), NEW.created_at)
  ON CONFLICT (id) DO UPDATE
    SET full_name = EXCLUDED.full_name, avatar_url = EXCLUDED.avatar_url;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.sync_public_profile() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS sync_public_profile ON public.profiles;
CREATE TRIGGER sync_public_profile
  AFTER INSERT OR UPDATE OF full_name, avatar_url ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.sync_public_profile();

-- Foreign keys so the API can embed public_profiles, as it did through the view:
--   contractor_profiles?select=*,profiles:public_profiles(full_name)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'contractor_profiles_user_id_public_fkey') THEN
    ALTER TABLE public.contractor_profiles
      ADD CONSTRAINT contractor_profiles_user_id_public_fkey
      FOREIGN KEY (user_id) REFERENCES public.public_profiles (id) ON DELETE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'contractor_reviews_homeowner_id_public_fkey') THEN
    ALTER TABLE public.contractor_reviews
      ADD CONSTRAINT contractor_reviews_homeowner_id_public_fkey
      FOREIGN KEY (homeowner_id) REFERENCES public.public_profiles (id) ON DELETE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'project_requests_homeowner_id_public_fkey') THEN
    ALTER TABLE public.project_requests
      ADD CONSTRAINT project_requests_homeowner_id_public_fkey
      FOREIGN KEY (homeowner_id) REFERENCES public.public_profiles (id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'supplier_profiles_user_id_public_fkey') THEN
    ALTER TABLE public.supplier_profiles
      ADD CONSTRAINT supplier_profiles_user_id_public_fkey
      FOREIGN KEY (user_id) REFERENCES public.public_profiles (id) ON DELETE CASCADE;
  END IF;
END $$;

-- 5. public_contractor_project_experiences --------------------------------------------------------
-- Was a SECURITY DEFINER, auto-updatable view with INSERT/UPDATE/DELETE granted to anon: anyone could
-- edit or delete any contractor's project history. Read-only now, and it runs as the caller (the base
-- table already allows public reads of every column except client_phone).
REVOKE ALL ON public.public_contractor_project_experiences FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.public_contractor_project_experiences TO anon, authenticated;
ALTER VIEW public.public_contractor_project_experiences SET (security_invoker = true);

-- 6. Advisor findings ----------------------------------------------------------------------------
-- Trigger helper with a role-mutable search_path.
ALTER FUNCTION public.update_updated_at_column() SET search_path = '';
-- has_role() should not be callable by anonymous visitors. The two public-read policies that called it
-- no longer need it: admins read through their own "manage all" policies.
DROP POLICY IF EXISTS "supplier_profiles: public read approved" ON public.supplier_profiles;
CREATE POLICY "supplier_profiles: public read approved" ON public.supplier_profiles
  FOR SELECT TO anon, authenticated
  USING (approval_status = 'approved' OR user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "Public can read approved products" ON public.supplier_products;
DROP POLICY IF EXISTS "supplier_products: public read approved" ON public.supplier_products;
CREATE POLICY "supplier_products: public read approved" ON public.supplier_products
  FOR SELECT TO anon, authenticated
  USING (
    supplier_id IN (SELECT sp.id FROM public.supplier_profiles sp WHERE sp.approval_status = 'approved')
    OR supplier_id IN (SELECT sp.id FROM public.supplier_profiles sp WHERE sp.user_id = (SELECT auth.uid()))
  );
DROP POLICY IF EXISTS "supplier_products: admins manage all" ON public.supplier_products;
CREATE POLICY "supplier_products: admins manage all" ON public.supplier_products
  FOR ALL TO authenticated
  USING (public.has_role((SELECT auth.uid()), 'admin'))
  WITH CHECK (public.has_role((SELECT auth.uid()), 'admin'));

REVOKE EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated, service_role;
