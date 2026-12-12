-- =============================================================================
-- PHASE 5 — feed likes & comments in the database
-- =============================================================================
-- Before: a like/comment on someone else's post was written by rewriting that
-- contractor's whole contractor_profiles.reference_contacts.social_posts JSON
-- (any user could overwrite any contractor's posts). Phase 1 closed that write,
-- which left likes/comments in the visitor's localStorage only.
-- Now: one row per like / comment, owned by the user who made it.
-- Post ids are the client-generated ids inside social_posts (text).
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.feed_post_likes (
  post_id       text NOT NULL CHECK (char_length(post_id) BETWEEN 1 AND 200),
  user_id       uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  contractor_id uuid REFERENCES public.contractor_profiles(id) ON DELETE CASCADE,
  created_at    timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (post_id, user_id)
);
CREATE INDEX IF NOT EXISTS feed_post_likes_post_idx ON public.feed_post_likes (post_id);

CREATE TABLE IF NOT EXISTS public.feed_post_comments (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id       text NOT NULL CHECK (char_length(post_id) BETWEEN 1 AND 200),
  user_id       uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  contractor_id uuid REFERENCES public.contractor_profiles(id) ON DELETE CASCADE,
  author_name   text NOT NULL DEFAULT '' CHECK (char_length(author_name) <= 120),
  body          text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 2000),
  created_at    timestamptz NOT NULL DEFAULT now()  -- AGENTS.md: every comment has a creation timestamp
);
CREATE INDEX IF NOT EXISTS feed_post_comments_post_idx ON public.feed_post_comments (post_id, created_at DESC);

ALTER TABLE public.feed_post_likes    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.feed_post_comments ENABLE ROW LEVEL SECURITY;
SELECT public._drop_all_policies('public', 'feed_post_likes');
SELECT public._drop_all_policies('public', 'feed_post_comments');

-- Likes and comments on public posts are public.
CREATE POLICY "feed_post_likes: public read" ON public.feed_post_likes FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "feed_post_likes: like as yourself" ON public.feed_post_likes FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY "feed_post_likes: unlike your own" ON public.feed_post_likes FOR DELETE TO authenticated USING (user_id = auth.uid());

CREATE POLICY "feed_post_comments: public read" ON public.feed_post_comments FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "feed_post_comments: comment as yourself" ON public.feed_post_comments FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY "feed_post_comments: edit own" ON public.feed_post_comments FOR UPDATE TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY "feed_post_comments: author, post owner or admin deletes" ON public.feed_post_comments FOR DELETE TO authenticated
  USING (
    user_id = auth.uid()
    OR contractor_id IN (SELECT id FROM public.contractor_profiles WHERE user_id = auth.uid())
    OR public.has_role(auth.uid(), 'admin')
  );

REVOKE ALL ON TABLE public.feed_post_likes, public.feed_post_comments FROM anon;
GRANT SELECT ON TABLE public.feed_post_likes, public.feed_post_comments TO anon;
GRANT SELECT, INSERT, DELETE ON TABLE public.feed_post_likes TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.feed_post_comments TO authenticated;

-- Aggregates for a page of posts (one round trip).
CREATE OR REPLACE FUNCTION public.feed_post_stats(_post_ids text[])
RETURNS TABLE (post_id text, likes_count bigint, comments_count bigint, liked_by_me boolean)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
  SELECT p.post_id,
         (SELECT count(*) FROM public.feed_post_likes l WHERE l.post_id = p.post_id),
         (SELECT count(*) FROM public.feed_post_comments c WHERE c.post_id = p.post_id),
         EXISTS (SELECT 1 FROM public.feed_post_likes l WHERE l.post_id = p.post_id AND l.user_id = auth.uid())
  FROM unnest(_post_ids) AS p(post_id)
$$;
REVOKE ALL ON FUNCTION public.feed_post_stats(text[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.feed_post_stats(text[]) TO anon, authenticated;
