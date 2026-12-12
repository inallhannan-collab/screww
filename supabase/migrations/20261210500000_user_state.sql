-- Phase 6: per-user state that only lived in one browser's localStorage moves into the database.
--   * contractor_follows : "follow" / "save" a contractor (one concept in the UI).
--   * saved_items        : saved feed posts and liked/saved job posts.
-- Contractor availability already lives in contractor_profiles.reference_contacts.availability_status;
-- only the client was changed so the database value wins over the local cache.
-- Idempotent: safe to run more than once.

-- ---------------------------------------------------------------------------
-- contractor_follows
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.contractor_follows (
  follower_id   uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
  contractor_id uuid NOT NULL REFERENCES public.contractor_profiles(id) ON DELETE CASCADE,
  created_at    timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (follower_id, contractor_id)
);
CREATE INDEX IF NOT EXISTS contractor_follows_contractor_idx
  ON public.contractor_follows (contractor_id, created_at DESC);

ALTER TABLE public.contractor_follows ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.contractor_follows FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, DELETE ON public.contractor_follows TO authenticated;
GRANT ALL ON public.contractor_follows TO service_role;

DROP POLICY IF EXISTS "contractor_follows: follower or contractor reads" ON public.contractor_follows;
CREATE POLICY "contractor_follows: follower or contractor reads" ON public.contractor_follows
  FOR SELECT TO authenticated
  USING (
    follower_id = (SELECT auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.contractor_profiles cp
      WHERE cp.id = contractor_follows.contractor_id AND cp.user_id = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS "contractor_follows: follow as yourself" ON public.contractor_follows;
CREATE POLICY "contractor_follows: follow as yourself" ON public.contractor_follows
  FOR INSERT TO authenticated
  WITH CHECK (
    follower_id = (SELECT auth.uid())
    AND NOT EXISTS (
      SELECT 1 FROM public.contractor_profiles cp
      WHERE cp.id = contractor_follows.contractor_id AND cp.user_id = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS "contractor_follows: unfollow own" ON public.contractor_follows;
CREATE POLICY "contractor_follows: unfollow own" ON public.contractor_follows
  FOR DELETE TO authenticated
  USING (follower_id = (SELECT auth.uid()));

-- ---------------------------------------------------------------------------
-- saved_items
-- ---------------------------------------------------------------------------
-- Feed posts live inside contractor_profiles.reference_contacts (JSON), so a saved post keeps a
-- small snapshot to render the Saved list. Jobs only need the id.
CREATE TABLE IF NOT EXISTS public.saved_items (
  user_id    uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
  item_type  text NOT NULL,
  item_id    text NOT NULL,
  snapshot   jsonb DEFAULT '{}'::jsonb,  -- NULL allowed: bulk inserts send null for missing keys
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, item_type, item_id),
  CONSTRAINT saved_items_values_check CHECK (
    item_type IN ('post', 'job')
    AND char_length(item_id) BETWEEN 1 AND 100
    AND (item_type <> 'job' OR item_id ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$')
    AND jsonb_typeof(snapshot) = 'object'
    AND pg_column_size(snapshot) <= 16384
  )
);
CREATE INDEX IF NOT EXISTS saved_items_user_recent_idx
  ON public.saved_items (user_id, item_type, created_at DESC);

ALTER TABLE public.saved_items ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.saved_items FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE (snapshot), DELETE ON public.saved_items TO authenticated;
GRANT ALL ON public.saved_items TO service_role;

DROP POLICY IF EXISTS "saved_items: own rows" ON public.saved_items;
CREATE POLICY "saved_items: own rows" ON public.saved_items
  FOR ALL TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));

DROP TRIGGER IF EXISTS reject_inline_files ON public.saved_items;
CREATE TRIGGER reject_inline_files BEFORE INSERT OR UPDATE ON public.saved_items
  FOR EACH ROW EXECUTE FUNCTION public.reject_inline_files();

-- ---------------------------------------------------------------------------
-- Row caps: bound how much one account can store (a cap, not a rate, so bulk import still works)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.enforce_user_row_cap()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  owner_id uuid := (to_jsonb(NEW) ->> TG_ARGV[0])::uuid;
  max_rows integer := TG_ARGV[1]::integer;
  current_rows integer;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN NEW;  -- service role / maintenance
  END IF;
  -- Serialise concurrent inserts for the same owner so the cap cannot be raced.
  PERFORM pg_advisory_xact_lock(hashtextextended(TG_TABLE_NAME || ':' || owner_id::text, 0));
  EXECUTE format('SELECT count(*) FROM public.%I WHERE %I = $1', TG_TABLE_NAME, TG_ARGV[0])
    INTO current_rows USING owner_id;
  IF current_rows >= max_rows THEN
    RAISE EXCEPTION '%', TG_ARGV[2] USING ERRCODE = 'P0001', HINT = 'row_cap';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.enforce_user_row_cap() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS row_cap ON public.contractor_follows;
CREATE TRIGGER row_cap BEFORE INSERT ON public.contractor_follows FOR EACH ROW
  EXECUTE FUNCTION public.enforce_user_row_cap('follower_id', '1000', 'You can follow up to 1000 contractors.');
DROP TRIGGER IF EXISTS row_cap ON public.saved_items;
CREATE TRIGGER row_cap BEFORE INSERT ON public.saved_items FOR EACH ROW
  EXECUTE FUNCTION public.enforce_user_row_cap('user_id', '2000', 'You can save up to 2000 items.');

-- ---------------------------------------------------------------------------
-- One-time import of what a device had saved locally before this release
-- ---------------------------------------------------------------------------
-- SECURITY INVOKER: the caller's own RLS policies apply. Unknown ids are skipped, not errors.
CREATE OR REPLACE FUNCTION public.import_local_user_state(
  _contractor_ids uuid[] DEFAULT '{}',
  _posts jsonb DEFAULT '[]'::jsonb,
  _job_ids uuid[] DEFAULT '{}'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  me uuid := auth.uid();
  n_follows integer := 0;
  n_posts integer := 0;
  n_jobs integer := 0;
  c_ids uuid[] := (COALESCE(_contractor_ids, '{}'::uuid[]))[1:500];
  j_ids uuid[] := (COALESCE(_job_ids, '{}'::uuid[]))[1:500];
BEGIN
  IF me IS NULL THEN
    RAISE EXCEPTION 'Not signed in' USING ERRCODE = '42501';
  END IF;

  WITH ins AS (
    INSERT INTO public.contractor_follows (follower_id, contractor_id)
    SELECT DISTINCT me, cp.id
    FROM public.contractor_profiles cp
    WHERE (cp.id = ANY (c_ids) OR cp.user_id = ANY (c_ids))
      AND cp.user_id IS DISTINCT FROM me
    ON CONFLICT DO NOTHING
    RETURNING 1
  ) SELECT count(*) INTO n_follows FROM ins;

  IF jsonb_typeof(_posts) = 'array' THEN
    WITH src AS (
      SELECT e.value AS v
      FROM jsonb_array_elements(_posts) WITH ORDINALITY AS e(value, ord)
      WHERE e.ord <= 500 AND jsonb_typeof(e.value) = 'object'
    ),
    clean AS (
      SELECT left(v ->> 'id', 100) AS item_id,
             CASE WHEN position(';base64,' IN v::text) > 0 OR pg_column_size(v) > 16384
                  THEN (v - 'media' - 'content') || jsonb_build_object('content', left(COALESCE(v ->> 'content', ''), 2000))
                  ELSE v END AS snap
      FROM src
      WHERE COALESCE(v ->> 'id', '') <> ''
    ),
    ins AS (
      INSERT INTO public.saved_items (user_id, item_type, item_id, snapshot)
      SELECT DISTINCT ON (item_id) me, 'post', item_id, snap
      FROM clean
      WHERE position(';base64,' IN snap::text) = 0 AND pg_column_size(snap) <= 16384
      ON CONFLICT DO NOTHING
      RETURNING 1
    ) SELECT count(*) INTO n_posts FROM ins;
  END IF;

  WITH ins AS (
    INSERT INTO public.saved_items (user_id, item_type, item_id)
    SELECT DISTINCT me, 'job', j::text
    FROM unnest(j_ids) AS j
    ON CONFLICT DO NOTHING
    RETURNING 1
  ) SELECT count(*) INTO n_jobs FROM ins;

  RETURN jsonb_build_object('follows', n_follows, 'posts', n_posts, 'jobs', n_jobs);
END;
$$;
REVOKE ALL ON FUNCTION public.import_local_user_state(uuid[], jsonb, uuid[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.import_local_user_state(uuid[], jsonb, uuid[]) TO authenticated;

-- ---------------------------------------------------------------------------
-- Public follower count (counts only, never who follows whom)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.contractor_follower_count(_contractor_id uuid)
RETURNS integer
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT count(*)::integer FROM public.contractor_follows WHERE contractor_id = _contractor_id;
$$;
REVOKE ALL ON FUNCTION public.contractor_follower_count(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.contractor_follower_count(uuid) TO anon, authenticated;
