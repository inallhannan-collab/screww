-- Phase 5: data integrity, audit trail, server-side limits, housekeeping (idempotent).
--
-- 1. updated_at kept by the database on every table that has the column.
-- 2. Size/range constraints (NOT VALID first so old rows never block the deploy; validated when clean).
-- 3. Indexes for every foreign key and the hot query paths (Security Advisor "unindexed_foreign_keys").
-- 4. audit_log: who changed roles, approvals, verification, blocks and KYC, and when.
-- 5. Per-user write limits enforced in the database (job posts, reviews, comments, tickets, requests).
-- 6. profile_views: names and roles come from the server, repeat views within 30 minutes are dropped.
-- 7. app_config: public settings (minimum app version, maintenance banner) and the health check.
-- 8. Housekeeping job (pg_cron, free) for rate-limit events, old notifications and logs.
-- 9. RLS policies call auth.uid() once per query, not once per row (Advisor "auth_rls_initplan").

-- 1. updated_at -------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.set_updated_at() FROM PUBLIC, anon, authenticated;

DO $$
DECLARE
  t text;
BEGIN
  FOR t IN
    SELECT c.table_name FROM information_schema.columns c
    JOIN information_schema.tables tb ON tb.table_schema = c.table_schema AND tb.table_name = c.table_name
    WHERE c.table_schema = 'public' AND c.column_name = 'updated_at' AND tb.table_type = 'BASE TABLE'
      AND c.table_name NOT IN ('supplier_materials', 'supplier_requests', 'app_config') -- already have one / own below
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS set_updated_at ON public.%I', t);
    EXECUTE format('CREATE TRIGGER set_updated_at BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.set_updated_at()', t);
  END LOOP;
END $$;

-- 2. Constraints --------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION pg_temp.add_check(_table text, _name text, _expr text)
RETURNS void
LANGUAGE plpgsql
AS $$
BEGIN
  IF to_regclass('public.' || _table) IS NULL THEN
    RETURN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = _name AND conrelid = ('public.' || _table)::regclass) THEN
    EXECUTE format('ALTER TABLE public.%I ADD CONSTRAINT %I CHECK (%s) NOT VALID', _table, _name, _expr);
  END IF;
  BEGIN
    EXECUTE format('ALTER TABLE public.%I VALIDATE CONSTRAINT %I', _table, _name);
  EXCEPTION WHEN check_violation THEN
    RAISE NOTICE 'Constraint %.% left NOT VALID: existing rows break it (new writes are still checked).', _table, _name;
  END;
END;
$$;

SELECT pg_temp.add_check('profiles', 'profiles_lengths_check',
  'char_length(full_name) <= 120 AND char_length(COALESCE(phone, '''')) <= 20 AND char_length(COALESCE(location, '''')) <= 200 AND char_length(COALESCE(avatar_url, '''')) <= 1000');
SELECT pg_temp.add_check('job_posts', 'job_posts_lengths_check',
  'char_length(title) <= 200 AND char_length(COALESCE(description, '''')) <= 20000 AND char_length(COALESCE(city, '''')) <= 120 AND char_length(COALESCE(homeowner_name, '''')) <= 120');
SELECT pg_temp.add_check('job_posts', 'job_posts_values_check',
  'COALESCE(status, ''open'') IN (''open'', ''closed'', ''cancelled'', ''removed'', ''completed'', ''in_progress'')
   AND COALESCE(visibility, ''public'') IN (''public'', ''private'')
   AND COALESCE(post_type, ''contractor'') IN (''contractor'', ''supplier'')
   AND COALESCE(interested_count, 0) >= 0');
SELECT pg_temp.add_check('contractor_profiles', 'contractor_profiles_values_check',
  'COALESCE(years_experience, 0) BETWEEN 0 AND 80
   AND COALESCE(pricing_min, 0) >= 0 AND COALESCE(pricing_max, 0) >= 0
   AND char_length(COALESCE(business_name, '''')) <= 150
   AND char_length(COALESCE(bio, '''')) <= 5000
   AND pg_column_size(reference_contacts) <= 2097152');
SELECT pg_temp.add_check('contractor_reviews', 'contractor_reviews_feedback_check', 'char_length(COALESCE(feedback, '''')) <= 2000');
SELECT pg_temp.add_check('supplier_reviews', 'supplier_reviews_feedback_check', 'char_length(COALESCE(feedback, '''')) <= 2000');
SELECT pg_temp.add_check('project_requests', 'project_requests_values_check',
  'char_length(title) <= 200 AND char_length(COALESCE(description, '''')) <= 20000 AND COALESCE(price_estimate, 0) >= 0');
SELECT pg_temp.add_check('support_tickets', 'support_tickets_lengths_check',
  'char_length(COALESCE(subject, '''')) <= 200 AND char_length(COALESCE(message, '''')) <= 5000 AND char_length(COALESCE(admin_reply, '''')) <= 5000');
SELECT pg_temp.add_check('supplier_orders', 'supplier_orders_values_check', 'quantity > 0 AND total_price >= 0');
SELECT pg_temp.add_check('notifications', 'notifications_lengths_check',
  'char_length(title) <= 200 AND char_length(message) <= 2000 AND pg_column_size(data) <= 16384');

-- A contractor cannot review themselves.
CREATE OR REPLACE FUNCTION public.reviews_no_self_review()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  r jsonb := to_jsonb(NEW);  -- one function for two tables with different columns
BEGIN
  IF TG_TABLE_NAME = 'contractor_reviews' AND EXISTS (
       SELECT 1 FROM public.contractor_profiles cp
       WHERE cp.id = (r ->> 'contractor_id')::uuid AND cp.user_id = (r ->> 'homeowner_id')::uuid) THEN
    RAISE EXCEPTION 'You cannot review your own business' USING ERRCODE = '42501';
  END IF;
  IF TG_TABLE_NAME = 'supplier_reviews' AND EXISTS (
       SELECT 1 FROM public.supplier_profiles sp
       WHERE sp.id = (r ->> 'supplier_id')::uuid AND sp.user_id = (r ->> 'homeowner_id')::uuid) THEN
    RAISE EXCEPTION 'You cannot review your own business' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.reviews_no_self_review() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS reviews_no_self_review ON public.contractor_reviews;
CREATE TRIGGER reviews_no_self_review BEFORE INSERT OR UPDATE ON public.contractor_reviews
  FOR EACH ROW EXECUTE FUNCTION public.reviews_no_self_review();
DROP TRIGGER IF EXISTS reviews_no_self_review ON public.supplier_reviews;
CREATE TRIGGER reviews_no_self_review BEFORE INSERT OR UPDATE ON public.supplier_reviews
  FOR EACH ROW EXECUTE FUNCTION public.reviews_no_self_review();

-- 3. Indexes ------------------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS contractor_portfolio_contractor_id_idx ON public.contractor_portfolio (contractor_id);
CREATE INDEX IF NOT EXISTS contractor_reviews_contractor_id_idx ON public.contractor_reviews (contractor_id, created_at DESC);
CREATE INDEX IF NOT EXISTS contractor_reviews_homeowner_id_idx ON public.contractor_reviews (homeowner_id);
CREATE INDEX IF NOT EXISTS feed_post_comments_post_id_idx ON public.feed_post_comments (post_id, created_at);
CREATE INDEX IF NOT EXISTS feed_post_comments_contractor_id_idx ON public.feed_post_comments (contractor_id);
CREATE INDEX IF NOT EXISTS feed_post_comments_user_id_idx ON public.feed_post_comments (user_id);
CREATE INDEX IF NOT EXISTS feed_post_likes_contractor_id_idx ON public.feed_post_likes (contractor_id);
CREATE INDEX IF NOT EXISTS feed_post_likes_user_id_idx ON public.feed_post_likes (user_id);
CREATE INDEX IF NOT EXISTS job_posts_homeowner_id_idx ON public.job_posts (homeowner_id);
CREATE INDEX IF NOT EXISTS job_posts_user_id_idx ON public.job_posts (user_id);
CREATE INDEX IF NOT EXISTS job_posts_open_recent_idx ON public.job_posts (created_at DESC) WHERE status = 'open';
CREATE INDEX IF NOT EXISTS notifications_user_recent_idx ON public.notifications (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS profile_views_viewer_id_idx ON public.profile_views (viewer_id);
CREATE INDEX IF NOT EXISTS profile_views_target_recent_idx ON public.profile_views (target_user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS project_requests_contractor_id_idx ON public.project_requests (contractor_id, created_at DESC);
CREATE INDEX IF NOT EXISTS project_requests_homeowner_id_idx ON public.project_requests (homeowner_id, created_at DESC);
CREATE INDEX IF NOT EXISTS supplier_orders_customer_id_idx ON public.supplier_orders (customer_id);
CREATE INDEX IF NOT EXISTS supplier_orders_product_id_idx ON public.supplier_orders (product_id);
CREATE INDEX IF NOT EXISTS supplier_orders_supplier_id_idx ON public.supplier_orders (supplier_id);
CREATE INDEX IF NOT EXISTS supplier_products_supplier_id_idx ON public.supplier_products (supplier_id);
CREATE INDEX IF NOT EXISTS supplier_requests_customer_id_idx ON public.supplier_requests (customer_id);
CREATE INDEX IF NOT EXISTS supplier_reviews_homeowner_id_idx ON public.supplier_reviews (homeowner_id);
CREATE INDEX IF NOT EXISTS supplier_reviews_supplier_id_idx ON public.supplier_reviews (supplier_id);
CREATE INDEX IF NOT EXISTS support_tickets_user_id_idx ON public.support_tickets (user_id);
CREATE INDEX IF NOT EXISTS suspicious_activity_log_user_id_idx ON public.suspicious_activity_log (user_id);
DROP INDEX IF EXISTS public.idx_notifications_user_id; -- covered by notifications_user_recent_idx

-- 4. Audit log ----------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.audit_log (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  at timestamptz NOT NULL DEFAULT now(),
  actor uuid,                       -- auth.uid() of whoever made the change (NULL = service role / SQL)
  action text NOT NULL,             -- INSERT / UPDATE / DELETE
  table_name text NOT NULL,
  row_id text,
  changes jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX IF NOT EXISTS audit_log_at_idx ON public.audit_log (at DESC);
CREATE INDEX IF NOT EXISTS audit_log_row_idx ON public.audit_log (table_name, row_id);
ALTER TABLE public.audit_log ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "audit_log: admins read" ON public.audit_log;
CREATE POLICY "audit_log: admins read" ON public.audit_log FOR SELECT TO authenticated
  USING (public.has_role((SELECT auth.uid()), 'admin'));
REVOKE ALL ON public.audit_log FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.audit_log TO authenticated;
GRANT ALL ON public.audit_log TO service_role;

-- Trigger args: the columns worth recording. Only those that changed are stored (old -> new).
CREATE OR REPLACE FUNCTION public.audit_row_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  o jsonb := CASE WHEN TG_OP <> 'INSERT' THEN to_jsonb(OLD) ELSE '{}'::jsonb END;
  n jsonb := CASE WHEN TG_OP <> 'DELETE' THEN to_jsonb(NEW) ELSE '{}'::jsonb END;
  diff jsonb := '{}'::jsonb;
  col text;
BEGIN
  -- Fires only from triggers on the audited tables; writes only to audit_log.
  FOREACH col IN ARRAY TG_ARGV LOOP
    IF (o -> col) IS DISTINCT FROM (n -> col) THEN
      diff := diff || jsonb_build_object(col, jsonb_build_object('old', o -> col, 'new', n -> col));
    END IF;
  END LOOP;
  IF diff = '{}'::jsonb THEN
    RETURN NULL;
  END IF;
  INSERT INTO public.audit_log (actor, action, table_name, row_id, changes)
  VALUES (auth.uid(), TG_OP, TG_TABLE_NAME, COALESCE(n ->> 'id', o ->> 'id', n ->> 'user_id', o ->> 'user_id'), diff);
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.audit_row_change() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS audit ON public.user_roles;
CREATE TRIGGER audit AFTER INSERT OR UPDATE OR DELETE ON public.user_roles
  FOR EACH ROW EXECUTE FUNCTION public.audit_row_change('user_id', 'role');
DROP TRIGGER IF EXISTS audit ON public.profiles;
CREATE TRIGGER audit AFTER UPDATE OR DELETE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.audit_row_change('is_blocked', 'is_suspicious', 'email');
DROP TRIGGER IF EXISTS audit ON public.contractor_profiles;
CREATE TRIGGER audit AFTER UPDATE OR DELETE ON public.contractor_profiles
  FOR EACH ROW EXECUTE FUNCTION public.audit_row_change('approval_status', 'is_verified', 'verification_level', 'trust_score', 'business_name');
DROP TRIGGER IF EXISTS audit ON public.supplier_profiles;
CREATE TRIGGER audit AFTER UPDATE OR DELETE ON public.supplier_profiles
  FOR EACH ROW EXECUTE FUNCTION public.audit_row_change('approval_status', 'is_verified', 'business_name');
DROP TRIGGER IF EXISTS audit ON public.contractor_kyc;
CREATE TRIGGER audit AFTER INSERT OR UPDATE OR DELETE ON public.contractor_kyc
  FOR EACH ROW EXECUTE FUNCTION public.audit_row_change('govt_id_url', 'business_registration_url', 'status', 'verified_at');
DROP TRIGGER IF EXISTS audit ON public.verified_phones;
CREATE TRIGGER audit AFTER INSERT OR DELETE ON public.verified_phones
  FOR EACH ROW EXECUTE FUNCTION public.audit_row_change('user_id', 'phone', 'kind');

-- 5. Write limits -------------------------------------------------------------------------------
-- Trigger args: bucket name, window in seconds, max writes, message. Counts per signed-in user;
-- the service role and admins are not limited.
CREATE OR REPLACE FUNCTION public.enforce_write_limit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  caller uuid := auth.uid();
BEGIN
  IF caller IS NULL OR public.has_role(caller, 'admin') THEN
    RETURN NEW;
  END IF;
  IF NOT public.auth_rate_limit_hit(TG_ARGV[0] || ':' || caller::text, TG_ARGV[1]::integer, TG_ARGV[2]::integer) THEN
    RAISE EXCEPTION '%', TG_ARGV[3] USING ERRCODE = 'P0001', HINT = 'rate_limited';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.enforce_write_limit() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS write_limit ON public.job_posts;
CREATE TRIGGER write_limit BEFORE INSERT ON public.job_posts FOR EACH ROW
  EXECUTE FUNCTION public.enforce_write_limit('write:job_posts', '86400', '10', 'You can post up to 10 projects a day.');
DROP TRIGGER IF EXISTS write_limit ON public.project_requests;
CREATE TRIGGER write_limit BEFORE INSERT ON public.project_requests FOR EACH ROW
  EXECUTE FUNCTION public.enforce_write_limit('write:project_requests', '86400', '30', 'You can send up to 30 requests a day.');
DROP TRIGGER IF EXISTS write_limit ON public.contractor_reviews;
CREATE TRIGGER write_limit BEFORE INSERT ON public.contractor_reviews FOR EACH ROW
  EXECUTE FUNCTION public.enforce_write_limit('write:reviews', '86400', '10', 'You can write up to 10 reviews a day.');
DROP TRIGGER IF EXISTS write_limit ON public.supplier_reviews;
CREATE TRIGGER write_limit BEFORE INSERT ON public.supplier_reviews FOR EACH ROW
  EXECUTE FUNCTION public.enforce_write_limit('write:reviews', '86400', '10', 'You can write up to 10 reviews a day.');
DROP TRIGGER IF EXISTS write_limit ON public.feed_post_comments;
CREATE TRIGGER write_limit BEFORE INSERT ON public.feed_post_comments FOR EACH ROW
  EXECUTE FUNCTION public.enforce_write_limit('write:comments', '3600', '60', 'You are commenting too fast. Please wait a little.');
DROP TRIGGER IF EXISTS write_limit ON public.support_tickets;
CREATE TRIGGER write_limit BEFORE INSERT ON public.support_tickets FOR EACH ROW
  EXECUTE FUNCTION public.enforce_write_limit('write:support', '86400', '10', 'You can open up to 10 support tickets a day.');
DROP TRIGGER IF EXISTS write_limit ON public.supplier_orders;
CREATE TRIGGER write_limit BEFORE INSERT ON public.supplier_orders FOR EACH ROW
  EXECUTE FUNCTION public.enforce_write_limit('write:orders', '86400', '30', 'You can place up to 30 orders a day.');

-- 6. profile_views ------------------------------------------------------------------------------
-- ---------------------------------------------------------------------------
-- Client IP for anonymous rate limits.
-- Cloudflare (in front of Supabase) sets cf-connecting-ip and clients cannot override it;
-- the first x-forwarded-for entry is only a fallback because a client can prepend to it.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.request_ip()
RETURNS text
LANGUAGE sql
STABLE
SET search_path = ''
AS $$
  SELECT left(COALESCE(
    NULLIF(h ->> 'cf-connecting-ip', ''),
    NULLIF(h ->> 'x-real-ip', ''),
    NULLIF(trim(split_part(COALESCE(h ->> 'x-forwarded-for', ''), ',', 1)), ''),
    'unknown'
  ), 64)
  FROM (SELECT COALESCE(NULLIF(current_setting('request.headers', true), ''), '{}')::jsonb AS h) s;
$$;
REVOKE ALL ON FUNCTION public.request_ip() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.request_ip() TO service_role;

CREATE OR REPLACE FUNCTION public.profile_views_before_insert()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  caller uuid := auth.uid();
  ip text;
  owner_id uuid;
BEGIN
  -- The viewed profile's owner comes from the target, never from the client.
  SELECT cp.user_id INTO owner_id FROM public.contractor_profiles cp WHERE cp.id = NEW.target_id OR cp.user_id = NEW.target_id LIMIT 1;
  IF owner_id IS NULL THEN
    SELECT sp.user_id INTO owner_id FROM public.supplier_profiles sp WHERE sp.id = NEW.target_id OR sp.user_id = NEW.target_id LIMIT 1;
  END IF;
  IF owner_id IS NULL OR owner_id = caller THEN
    RETURN NULL; -- unknown profile or your own: not recorded
  END IF;
  NEW.target_user_id := owner_id;
  NEW.target_type := CASE WHEN NEW.target_type = 'supplier' THEN 'supplier' ELSE 'contractor' END;
  NEW.viewer_id := caller;
  NEW.created_at := now();
  NEW.viewer_location := left(COALESCE(NEW.viewer_location, ''), 100);

  IF caller IS NULL THEN
    NEW.viewer_name := 'Anonymous Visitor';
    NEW.viewer_role := 'visitor';
    ip := public.request_ip();
    IF NOT public.auth_rate_limit_hit('view:' || ip || ':' || owner_id::text, 1800, 1) THEN
      RETURN NULL;
    END IF;
  ELSE
    SELECT COALESCE(NULLIF(p.full_name, ''), 'SCREWW member') INTO NEW.viewer_name FROM public.public_profiles p WHERE p.id = caller;
    NEW.viewer_name := COALESCE(NEW.viewer_name, 'SCREWW member');
    SELECT r.role::text INTO NEW.viewer_role FROM public.user_roles r WHERE r.user_id = caller
      ORDER BY CASE r.role WHEN 'contractor' THEN 1 WHEN 'supplier' THEN 2 ELSE 3 END LIMIT 1;
    NEW.viewer_role := COALESCE(NEW.viewer_role, 'homeowner');
    IF EXISTS (SELECT 1 FROM public.profile_views v
               WHERE v.viewer_id = caller AND v.target_user_id = owner_id AND v.created_at > now() - interval '30 minutes') THEN
      RETURN NULL;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.profile_views_before_insert() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS profile_views_before_insert ON public.profile_views;
CREATE TRIGGER profile_views_before_insert BEFORE INSERT ON public.profile_views
  FOR EACH ROW EXECUTE FUNCTION public.profile_views_before_insert();

-- 7. app_config ---------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.app_config (
  key text PRIMARY KEY CHECK (key ~ '^[a-z0-9_]{1,64}$'),
  value jsonb NOT NULL DEFAULT 'null'::jsonb,
  is_public boolean NOT NULL DEFAULT false,
  description text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.app_config ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "app_config: public keys readable" ON public.app_config;
CREATE POLICY "app_config: public keys readable" ON public.app_config FOR SELECT TO anon, authenticated USING (is_public);
DROP POLICY IF EXISTS "app_config: admins manage" ON public.app_config;
CREATE POLICY "app_config: admins manage" ON public.app_config FOR ALL TO authenticated
  USING (public.has_role((SELECT auth.uid()), 'admin')) WITH CHECK (public.has_role((SELECT auth.uid()), 'admin'));
REVOKE ALL ON public.app_config FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.app_config TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.app_config TO authenticated;
GRANT ALL ON public.app_config TO service_role;
DROP TRIGGER IF EXISTS set_updated_at ON public.app_config;
CREATE TRIGGER set_updated_at BEFORE UPDATE ON public.app_config FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
DROP TRIGGER IF EXISTS audit ON public.app_config;
CREATE TRIGGER audit AFTER INSERT OR UPDATE OR DELETE ON public.app_config
  FOR EACH ROW EXECUTE FUNCTION public.audit_row_change('key', 'value', 'is_public');

INSERT INTO public.app_config (key, value, is_public, description) VALUES
  ('min_supported_app_version', '"1.0.0"', true, 'Android builds older than this must update (Settings → app update prompt).'),
  ('latest_app_version', '"1.0.0"', true, 'Shown in the optional update prompt.'),
  ('maintenance_message', '""', true, 'Non-empty text shows a banner to everyone.')
ON CONFLICT (key) DO NOTHING;

-- 8. Housekeeping -------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.run_housekeeping()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  r jsonb := '{}'::jsonb;
  n bigint;
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Not allowed' USING ERRCODE = '42501';
  END IF;
  DELETE FROM public.auth_rate_events WHERE created_at < now() - interval '2 days';
  GET DIAGNOSTICS n = ROW_COUNT; r := r || jsonb_build_object('rate_events', n);
  DELETE FROM public.notifications WHERE is_read AND created_at < now() - interval '120 days';
  GET DIAGNOSTICS n = ROW_COUNT; r := r || jsonb_build_object('read_notifications', n);
  DELETE FROM public.notifications WHERE created_at < now() - interval '365 days';
  GET DIAGNOSTICS n = ROW_COUNT; r := r || jsonb_build_object('old_notifications', n);
  DELETE FROM public.profile_views WHERE created_at < now() - interval '400 days';
  GET DIAGNOSTICS n = ROW_COUNT; r := r || jsonb_build_object('profile_views', n);
  DELETE FROM public.suspicious_activity_log WHERE resolved AND created_at < now() - interval '365 days';
  GET DIAGNOSTICS n = ROW_COUNT; r := r || jsonb_build_object('resolved_flags', n);
  DELETE FROM public.audit_log WHERE at < now() - interval '2 years';
  GET DIAGNOSTICS n = ROW_COUNT; r := r || jsonb_build_object('audit_log', n);
  RETURN r;
END;
$$;
REVOKE ALL ON FUNCTION public.run_housekeeping() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.run_housekeeping() TO service_role;

-- pg_cron is free on every Supabase plan. If it cannot be enabled here, enable it in
-- Dashboard → Database → Extensions and re-run this block.
DO $$
BEGIN
  BEGIN
    CREATE EXTENSION IF NOT EXISTS pg_cron;
  EXCEPTION WHEN OTHERS THEN
    RAISE NOTICE 'pg_cron not available: %', SQLERRM;
  END;
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.schedule('screww-housekeeping', '17 3 * * *', 'SELECT public.run_housekeeping()');
  END IF;
END $$;

-- 9. auth.uid() once per query ------------------------------------------------------------------
-- Rewrites every policy in public and storage so auth.uid() is wrapped in a sub-select (same
-- meaning; Postgres evaluates it once instead of per row). Safe to re-run.
DO $$
DECLARE
  p record;
  q text;
  c text;
  stmt text;
BEGIN
  FOR p IN
    SELECT n.nspname, cl.relname, pol.polname,
           pg_get_expr(pol.polqual, pol.polrelid) AS qual,
           pg_get_expr(pol.polwithcheck, pol.polrelid) AS chk
    FROM pg_policy pol
    JOIN pg_class cl ON cl.oid = pol.polrelid
    JOIN pg_namespace n ON n.oid = cl.relnamespace
    WHERE n.nspname IN ('public', 'storage')
  LOOP
    q := regexp_replace(p.qual, '(?<!SELECT )auth\.uid\(\)', '(SELECT auth.uid())', 'g');
    c := regexp_replace(p.chk, '(?<!SELECT )auth\.uid\(\)', '(SELECT auth.uid())', 'g');
    IF q IS DISTINCT FROM p.qual OR c IS DISTINCT FROM p.chk THEN
      stmt := format('ALTER POLICY %I ON %I.%I', p.polname, p.nspname, p.relname);
      IF q IS NOT NULL THEN stmt := stmt || format(' USING (%s)', q); END IF;
      IF c IS NOT NULL THEN stmt := stmt || format(' WITH CHECK (%s)', c); END IF;
      EXECUTE stmt;
    END IF;
  END LOOP;
END $$;
