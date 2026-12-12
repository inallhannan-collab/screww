# Phase 5 — Frontend authorisation & client state

## Done

- **Admin = database only.** `checkIsAdmin`, `AUTHORIZED_ADMIN_PHONES/EMAILS`, the hardcoded admin UUID
  in the bug/support services and root `make_admin_7032964717.sql` are gone. The admin page renders nothing until
  `rpc('is_admin')` (which uses `auth.uid()` → `user_roles`) returns `true`, and every admin query is still
  enforced by RLS.
- **Identity = Supabase session only.** `useAuth` no longer reads or writes `screww_custom_user`,
  `screww_cached_role` or `screww_user_id`. It deletes them on startup. All other readers (App routing guard,
  Navbar avatar, tabs auth hint, notifications hook, feed, onboarding, and the edit-profile writers in five
  screens) were removed. `tabs.tsx` used to look for a hardcoded auth key from a third Supabase project
  (`sb-zcgfskkewvrmxeyqfptj-…`) and now detects any `sb-*-auth-token`.
- **Feed likes & comments → database** (`20261202500000_phase5_feed_interactions.sql`):
  `feed_post_likes` (one row per user per post) and `feed_post_comments` (with `created_at`). Public read;
  only the author writes. The post owner or an admin can delete comments. Counts come from `feed_post_stats()`. `Feed.tsx`
  and `ContractorPostsFeed.tsx` write through `src/services/feedInteractionsDb.ts`. localStorage remains an
  instant-render cache, and broadcasts are unchanged (AGENTS.md §3). Existing counts and comments inside each
  post's JSON are kept and shown together with the new rows.

## localStorage inventory (≈380 references)

| Key (prefix) | Holds | Classification | Where the data lives now / should live |
|---|---|---|---|
| `screww_custom_user`, `screww_cached_role`, `screww_user_id` | fake identity | **removed** | Supabase session + `user_roles` |
| `screww_feed_like_*`, `screww_feed_likes_count_*`, `screww_feed_comments_*`, `screww_feed_comments_count_*`, `screww_user_commented_*`, `screww_commented_post_ids` | likes/comments | cache | `feed_post_likes`, `feed_post_comments` (**new**) |
| `screww_contractor_profile(_*)`, `screww_user_profile_*`, `screww_homeowner_profile_*` | profile copies | cache | `contractor_profiles`, `profiles` (DB is the source; caches only speed up first paint) |
| `screww_contractor_posts_*`, `screww_feed_contractor_posts`, `screww_feed_cached_posts_v1` | posts | cache | `contractor_profiles.reference_contacts.social_posts` |
| `screww_contractor_experiences_*`, `screww_onboarding_projects_*` | project history | cache | `contractor_project_experiences` |
| `screww_support_tickets`, `screww_app_notifications`, `screww_local_notifications` | tickets / notifications | cache | `support_tickets`, `notifications` |
| `screww_my_posted_job_ids`, `screww_project_visibility_*` | own job ids / visibility | cache | `job_posts` (`homeowner_id`, `visibility`) |
| `screww_interests_set_*`, `screww_contractor_interests_details_*`, `screww_job_interests_*` | job interests | cache | `job_interests` |
| `screww_onboarding_completed(_*)`, `screww_has_skipped_onboarding` | onboarding flag | cache / UI | `contractor_profiles.onboarding_completed` |
| `screww_verified_phone_*` | "phone verified" hint | UI hint | `verified_phones` (server-written) |
| `screww_project_draft` | unsent form | draft (OK) | — |
| `screww_last_active_route`, `screww_pin_v2_*`, `screww_visitor_client_id`, `screww_last_purge_at`, `screww_contractor_trade` | UI state | preference (OK) | — |
| `screww_followed_contractors`, `screww_contractor_followers_*` | follows | **only in localStorage** | proposed `contractor_follows` |
| saved contractors (`savedContractorsService`), `screww_saved_feed_posts` | bookmarks | **only in localStorage** | proposed `saved_items` |
| `screww_liked_projects_*` | homeowner likes on job posts | **only in localStorage** | proposed `saved_items` (kind `job`) |
| `screww_accepted_contractors_*`, `screww_declined_contractors_*` | homeowner decisions on responses | **only in localStorage** | `project_requests.status` already models acceptance. Wire it up |
| `screww_contractor_availability_*` | contractor "available" toggle | **only in localStorage** | proposed column `contractor_profiles.availability` |
| `screww_profile_views_*` | local view log | cache | `profile_views` |

### Data that exists only in the browser today. Proposed migration (not applied; review first)

```sql
CREATE TABLE public.contractor_follows (
  follower_id   uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  contractor_id uuid NOT NULL REFERENCES public.contractor_profiles(id) ON DELETE CASCADE,
  created_at    timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (follower_id, contractor_id)
);
ALTER TABLE public.contractor_follows ENABLE ROW LEVEL SECURITY;
CREATE POLICY "follow as yourself"    ON public.contractor_follows FOR INSERT TO authenticated WITH CHECK (follower_id = auth.uid());
CREATE POLICY "unfollow yourself"     ON public.contractor_follows FOR DELETE TO authenticated USING (follower_id = auth.uid());
CREATE POLICY "follower or contractor reads" ON public.contractor_follows FOR SELECT TO authenticated
  USING (follower_id = auth.uid() OR contractor_id IN (SELECT id FROM public.contractor_profiles WHERE user_id = auth.uid()));

CREATE TABLE public.saved_items (
  user_id    uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  kind       text NOT NULL CHECK (kind IN ('contractor', 'post', 'job')),
  item_id    text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, kind, item_id)
);
ALTER TABLE public.saved_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own saved items" ON public.saved_items FOR ALL TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

ALTER TABLE public.contractor_profiles ADD COLUMN IF NOT EXISTS availability text DEFAULT 'available';
```
Wiring these into `followerService`, `savedContractorsService`, `savedPostsService` and the job "like" button is
mechanical and touches only those services. It is listed under "needs your decision" because it changes what
other people can see (contractors would see their real followers).

## Not done in this phase (honest list)

- The remaining ~370 localStorage references are caches or UI state (table above). They were not migrated
  to React Query: each is a read-through cache of a DB table, and replacing them is part of the Phase 8
  file splits (JobBoard / ContractorDashboard), where the data hooks are extracted anyway.
- Several screens still try `.eq("phone", …)` profile lookups as a fallback for the old fake users.
  Under RLS they find only your own row, so they are harmless dead code, but should be removed during the Phase 8 refactor.
