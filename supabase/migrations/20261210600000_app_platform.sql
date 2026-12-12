-- Phase 8: account deletion that really deletes, data export, push tokens, client error reports.
-- Idempotent: safe to run more than once.

-- public.request_ip() (client IP for anonymous rate limits) is defined in 20261210400000.

-- ---------------------------------------------------------------------------
-- delete_user_account: v2
--   * also removes likes, comments, orders, KYC rows, verified phones, push tokens and views of the user
--   * supplier_orders.customer_id has no cascade, so v1 failed for anyone who had ordered from a supplier
-- Storage files are deleted by the app through the Storage API first (direct SQL deletes are blocked by
-- Supabase); anything left is removed by the orphan cleanup (scripts/storage/cleanup-orphans.mjs).
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.delete_user_account(target_user_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  caller uuid := auth.uid();
  pair text[];
  user_pairs text[][] := ARRAY[
    ARRAY['notifications', 'user_id'],
    ARRAY['support_tickets', 'user_id'],
    ARRAY['job_interests', 'contractor_id'],
    ARRAY['project_requests', 'homeowner_id'],
    ARRAY['contractor_reviews', 'homeowner_id'],
    ARRAY['supplier_reviews', 'homeowner_id'],
    ARRAY['supplier_requests', 'customer_id'],
    ARRAY['supplier_orders', 'customer_id'],
    ARRAY['feed_post_likes', 'user_id'],
    ARRAY['feed_post_comments', 'user_id'],
    ARRAY['contractor_kyc', 'user_id'],
    ARRAY['verified_phones', 'user_id'],
    ARRAY['device_tokens', 'user_id'],
    ARRAY['saved_items', 'user_id'],
    ARRAY['contractor_follows', 'follower_id'],
    ARRAY['job_posts', 'homeowner_id'],
    ARRAY['job_posts', 'user_id'],
    ARRAY['profile_views', 'viewer_id'],
    ARRAY['profile_views', 'target_user_id']
  ];
  contractor_pairs text[][] := ARRAY[
    ARRAY['contractor_portfolio', 'contractor_id'],
    ARRAY['contractor_project_experiences', 'contractor_id'],
    ARRAY['contractor_reviews', 'contractor_id'],
    ARRAY['project_requests', 'contractor_id'],
    ARRAY['trust_score_components', 'contractor_id'],
    ARRAY['feed_post_likes', 'contractor_id'],
    ARRAY['feed_post_comments', 'contractor_id'],
    ARRAY['contractor_follows', 'contractor_id']
  ];
  supplier_pairs text[][] := ARRAY[
    ARRAY['supplier_materials', 'supplier_id'],
    ARRAY['supplier_products', 'supplier_id'],
    ARRAY['supplier_reviews', 'supplier_id'],
    ARRAY['supplier_requests', 'supplier_id'],
    ARRAY['supplier_orders', 'supplier_id']
  ];
BEGIN
  IF caller IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;
  IF target_user_id IS NULL
     OR (target_user_id <> caller AND NOT public.has_role(caller, 'admin')) THEN
    RAISE EXCEPTION 'You can only delete your own account' USING ERRCODE = '42501';
  END IF;

  FOREACH pair SLICE 1 IN ARRAY contractor_pairs LOOP
    IF EXISTS (SELECT 1 FROM information_schema.columns
               WHERE table_schema = 'public' AND table_name = pair[1] AND column_name = pair[2]) THEN
      EXECUTE format(
        'DELETE FROM public.%I WHERE %I IN (SELECT id FROM public.contractor_profiles WHERE user_id = $1)',
        pair[1], pair[2]) USING target_user_id;
    END IF;
  END LOOP;

  FOREACH pair SLICE 1 IN ARRAY supplier_pairs LOOP
    IF EXISTS (SELECT 1 FROM information_schema.columns
               WHERE table_schema = 'public' AND table_name = pair[1] AND column_name = pair[2]) THEN
      EXECUTE format(
        'DELETE FROM public.%I WHERE %I IN (SELECT id FROM public.supplier_profiles WHERE user_id = $1)',
        pair[1], pair[2]) USING target_user_id;
    END IF;
  END LOOP;

  FOREACH pair SLICE 1 IN ARRAY user_pairs LOOP
    IF EXISTS (SELECT 1 FROM information_schema.columns
               WHERE table_schema = 'public' AND table_name = pair[1] AND column_name = pair[2]) THEN
      EXECUTE format('DELETE FROM public.%I WHERE %I = $1', pair[1], pair[2]) USING target_user_id;
    END IF;
  END LOOP;

  DELETE FROM public.contractor_profiles WHERE user_id = target_user_id;
  DELETE FROM public.supplier_profiles WHERE user_id = target_user_id;
  DELETE FROM public.user_roles WHERE user_id = target_user_id;
  DELETE FROM public.profiles WHERE id = target_user_id;
  DELETE FROM auth.users WHERE id = target_user_id;

  RETURN jsonb_build_object('success', true, 'message', 'Account and personal data deleted.');
END;
$$;
REVOKE ALL ON FUNCTION public.delete_user_account(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.delete_user_account(uuid) TO authenticated, service_role;

-- ---------------------------------------------------------------------------
-- export_my_data: everything stored about the caller, as one JSON document (DPDP Act / GDPR style).
-- Other people's data is not included: rows that point at the caller from others (reviews received,
-- followers, profile views) are counted, not listed.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.export_my_data()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  me uuid := auth.uid();
  result jsonb;
  part jsonb;
  pair text[];
  own_pairs text[][] := ARRAY[
    ARRAY['profile', 'profiles', 'id'],
    ARRAY['roles', 'user_roles', 'user_id'],
    ARRAY['contractor_profile', 'contractor_profiles', 'user_id'],
    ARRAY['supplier_profile', 'supplier_profiles', 'user_id'],
    ARRAY['kyc', 'contractor_kyc', 'user_id'],
    ARRAY['verified_phones', 'verified_phones', 'user_id'],
    ARRAY['job_posts', 'job_posts', 'homeowner_id'],
    ARRAY['interests_sent', 'job_interests', 'contractor_id'],
    ARRAY['project_requests_as_client', 'project_requests', 'homeowner_id'],
    ARRAY['reviews_written', 'contractor_reviews', 'homeowner_id'],
    ARRAY['supplier_reviews_written', 'supplier_reviews', 'homeowner_id'],
    ARRAY['supplier_orders', 'supplier_orders', 'customer_id'],
    ARRAY['supplier_requests', 'supplier_requests', 'customer_id'],
    ARRAY['support_tickets', 'support_tickets', 'user_id'],
    ARRAY['notifications', 'notifications', 'user_id'],
    ARRAY['feed_likes', 'feed_post_likes', 'user_id'],
    ARRAY['feed_comments', 'feed_post_comments', 'user_id'],
    ARRAY['following', 'contractor_follows', 'follower_id'],
    ARRAY['saved_items', 'saved_items', 'user_id'],
    ARRAY['profiles_viewed', 'profile_views', 'viewer_id'],
    ARRAY['devices', 'device_tokens', 'user_id']
  ];
  pro_pairs text[][] := ARRAY[
    ARRAY['portfolio', 'contractor_portfolio', 'contractor_id'],
    ARRAY['project_experiences', 'contractor_project_experiences', 'contractor_id'],
    ARRAY['project_requests_as_professional', 'project_requests', 'contractor_id']
  ];
BEGIN
  IF me IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;
  IF NOT public.auth_rate_limit_hit('export:' || me::text, 3600, 5) THEN
    RAISE EXCEPTION 'You can download your data 5 times an hour.' USING ERRCODE = 'P0001', HINT = 'rate_limited';
  END IF;

  result := jsonb_build_object(
    'exported_at', now(),
    'user_id', me,
    'account', (SELECT jsonb_build_object('email', u.email, 'phone', u.phone, 'created_at', u.created_at,
                                          'last_sign_in_at', u.last_sign_in_at)
                FROM auth.users u WHERE u.id = me)
  );

  FOREACH pair SLICE 1 IN ARRAY own_pairs LOOP
    IF to_regclass('public.' || pair[2]) IS NOT NULL THEN
      EXECUTE format(
        'SELECT COALESCE(jsonb_agg(to_jsonb(t)), ''[]''::jsonb) FROM (SELECT * FROM public.%I WHERE %I = $1 LIMIT 5000) t',
        pair[2], pair[3]) INTO part USING me;
      result := result || jsonb_build_object(pair[1], part);
    END IF;
  END LOOP;

  FOREACH pair SLICE 1 IN ARRAY pro_pairs LOOP
    EXECUTE format(
      'SELECT COALESCE(jsonb_agg(to_jsonb(t)), ''[]''::jsonb) FROM (SELECT * FROM public.%I WHERE %I IN '
      '(SELECT id FROM public.contractor_profiles WHERE user_id = $1) LIMIT 5000) t',
      pair[2], pair[3]) INTO part USING me;
    result := result || jsonb_build_object(pair[1], part);
  END LOOP;

  result := result || jsonb_build_object(
    'counts', jsonb_build_object(
      'reviews_received', (SELECT count(*) FROM public.contractor_reviews r
                           JOIN public.contractor_profiles cp ON cp.id = r.contractor_id WHERE cp.user_id = me),
      'followers', (SELECT count(*) FROM public.contractor_follows f
                    JOIN public.contractor_profiles cp ON cp.id = f.contractor_id WHERE cp.user_id = me),
      'profile_views_received', (SELECT count(*) FROM public.profile_views WHERE target_user_id = me)
    )
  );
  RETURN result;
END;
$$;
REVOKE ALL ON FUNCTION public.export_my_data() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.export_my_data() TO authenticated;

-- ---------------------------------------------------------------------------
-- Push notifications (Firebase Cloud Messaging, free)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.device_tokens (
  token        text PRIMARY KEY CHECK (char_length(token) BETWEEN 20 AND 4096),
  user_id      uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  platform     text NOT NULL DEFAULT 'android' CHECK (platform IN ('android', 'ios', 'web')),
  app_version  text CHECK (app_version IS NULL OR char_length(app_version) <= 32),
  created_at   timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS device_tokens_user_idx ON public.device_tokens (user_id);

ALTER TABLE public.device_tokens ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.device_tokens FROM PUBLIC, anon, authenticated;
GRANT SELECT, DELETE ON public.device_tokens TO authenticated;
GRANT ALL ON public.device_tokens TO service_role;

DROP POLICY IF EXISTS "device_tokens: own rows" ON public.device_tokens;
CREATE POLICY "device_tokens: own rows" ON public.device_tokens
  FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));
DROP POLICY IF EXISTS "device_tokens: delete own" ON public.device_tokens;
CREATE POLICY "device_tokens: delete own" ON public.device_tokens
  FOR DELETE TO authenticated USING (user_id = (SELECT auth.uid()));

-- A phone's token moves to whoever signed in last on it; at most 10 devices per account.
CREATE OR REPLACE FUNCTION public.register_device_token(_token text, _platform text DEFAULT 'android', _app_version text DEFAULT NULL)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  me uuid := auth.uid();
BEGIN
  IF me IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;
  IF _token IS NULL OR char_length(_token) NOT BETWEEN 20 AND 4096 OR _token ~ '\s' THEN
    RAISE EXCEPTION 'Invalid device token' USING ERRCODE = '22023';
  END IF;
  IF NOT public.auth_rate_limit_hit('push_register:' || me::text, 3600, 30) THEN
    RAISE EXCEPTION 'Too many device registrations' USING ERRCODE = 'P0001', HINT = 'rate_limited';
  END IF;

  INSERT INTO public.device_tokens (token, user_id, platform, app_version)
  VALUES (_token, me, COALESCE(NULLIF(_platform, ''), 'android'), left(_app_version, 32))
  ON CONFLICT (token) DO UPDATE
    SET user_id = EXCLUDED.user_id, platform = EXCLUDED.platform,
        app_version = EXCLUDED.app_version, last_seen_at = now();

  DELETE FROM public.device_tokens
  WHERE user_id = me AND token IN (
    SELECT token FROM public.device_tokens WHERE user_id = me ORDER BY last_seen_at DESC OFFSET 10
  );
END;
$$;
REVOKE ALL ON FUNCTION public.register_device_token(text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.register_device_token(text, text, text) TO authenticated;

-- After a notification row is written, ask the send-push Edge Function to deliver it.
-- Only the notification id is sent, so a leaked webhook secret cannot push arbitrary text.
-- Does nothing until both Vault secrets exist (docs/hardening/08-app-platform.md), and never blocks the insert.
DO $$
BEGIN
  BEGIN
    CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;
  EXCEPTION WHEN OTHERS THEN
    RAISE NOTICE 'pg_net not available: %', SQLERRM;
  END;
END;
$$;

CREATE OR REPLACE FUNCTION public.notify_push()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  fn_url text;
  secret text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.device_tokens WHERE user_id = NEW.user_id) THEN
    RETURN NEW;
  END IF;
  IF to_regclass('vault.decrypted_secrets') IS NULL OR to_regprocedure('net.http_post(text,jsonb,jsonb,jsonb,integer)') IS NULL THEN
    RETURN NEW;
  END IF;
  EXECUTE 'SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = $1' INTO fn_url USING 'push_function_url';
  EXECUTE 'SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = $1' INTO secret USING 'push_webhook_secret';
  IF fn_url IS NULL OR secret IS NULL THEN
    RETURN NEW;
  END IF;
  EXECUTE 'SELECT net.http_post(url := $1, body := $2, params := ''{}''::jsonb, headers := $3, timeout_milliseconds := 5000)'
    USING fn_url,
          jsonb_build_object('notification_id', NEW.id),
          jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', secret);
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'push not queued: %', SQLERRM;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.notify_push() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS notify_push ON public.notifications;
CREATE TRIGGER notify_push AFTER INSERT ON public.notifications
  FOR EACH ROW EXECUTE FUNCTION public.notify_push();

-- ---------------------------------------------------------------------------
-- Client error reports: free, self-hosted crash reporting for the web app and the Android WebView.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.client_error_reports (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  created_at  timestamptz NOT NULL DEFAULT now(),
  user_id     uuid,
  platform    text,
  app_version text,
  route       text,
  message     text NOT NULL,
  stack       text,
  user_agent  text
);
CREATE INDEX IF NOT EXISTS client_error_reports_recent_idx ON public.client_error_reports (created_at DESC);

ALTER TABLE public.client_error_reports ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.client_error_reports FROM PUBLIC, anon, authenticated;
GRANT SELECT, DELETE ON public.client_error_reports TO authenticated;
GRANT ALL ON public.client_error_reports TO service_role;

DROP POLICY IF EXISTS "client_error_reports: admins read" ON public.client_error_reports;
CREATE POLICY "client_error_reports: admins read" ON public.client_error_reports
  FOR SELECT TO authenticated USING (public.has_role((SELECT auth.uid()), 'admin'));
DROP POLICY IF EXISTS "client_error_reports: admins delete" ON public.client_error_reports;
CREATE POLICY "client_error_reports: admins delete" ON public.client_error_reports
  FOR DELETE TO authenticated USING (public.has_role((SELECT auth.uid()), 'admin'));

CREATE OR REPLACE FUNCTION public.report_client_error(
  _message text,
  _stack text DEFAULT NULL,
  _route text DEFAULT NULL,
  _platform text DEFAULT NULL,
  _app_version text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  me uuid := auth.uid();
  who text := COALESCE(me::text, 'ip:' || public.request_ip());
  ua text := left(COALESCE(current_setting('request.headers', true)::json ->> 'user-agent', ''), 300);
BEGIN
  IF COALESCE(_message, '') = '' THEN
    RETURN;
  END IF;
  -- 20 reports an hour per user or IP, and at most 3000 an hour in total, so it cannot fill the database.
  IF NOT public.auth_rate_limit_hit('clienterr:' || who, 3600, 20)
     OR NOT public.auth_rate_limit_hit('clienterr:all', 3600, 3000) THEN
    RETURN;
  END IF;
  INSERT INTO public.client_error_reports (user_id, platform, app_version, route, message, stack, user_agent)
  VALUES (
    me,
    left(_platform, 20),
    left(_app_version, 32),
    -- Path only: query strings and fragments can hold one-time codes.
    left(split_part(split_part(COALESCE(_route, ''), '?', 1), '#', 1), 300),
    left(_message, 1000),
    left(_stack, 6000),
    ua
  );
END;
$$;
REVOKE ALL ON FUNCTION public.report_client_error(text, text, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.report_client_error(text, text, text, text, text) TO anon, authenticated;

-- Retention for the new tables, scheduled next to the Phase 5 housekeeping job.
CREATE OR REPLACE FUNCTION public.run_app_housekeeping()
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
  DELETE FROM public.client_error_reports WHERE created_at < now() - interval '30 days';
  GET DIAGNOSTICS n = ROW_COUNT; r := r || jsonb_build_object('client_errors', n);
  DELETE FROM public.device_tokens WHERE last_seen_at < now() - interval '120 days';
  GET DIAGNOSTICS n = ROW_COUNT; r := r || jsonb_build_object('stale_device_tokens', n);
  RETURN r;
END;
$$;
REVOKE ALL ON FUNCTION public.run_app_housekeeping() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.run_app_housekeeping() TO service_role;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.schedule('screww-app-housekeeping', '37 3 * * *', 'SELECT public.run_app_housekeeping()');
  END IF;
END;
$$;

-- The app version gate reads these public keys (seeded in Phase 5); add the store link.
INSERT INTO public.app_config (key, value, is_public, description)
VALUES ('android_store_url', to_jsonb('https://play.google.com/store/apps/details?id=in.screww.app'::text), true,
        'Where the update prompt sends Android users')
ON CONFLICT (key) DO NOTHING;
