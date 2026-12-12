# Phase 6: user state in the database, roles from the database

## What was wrong

| Finding | Where | Effect |
|---|---|---|
| Followed / saved contractors lived only in localStorage | `savedContractorsService.ts`, `followerService.ts` | Lost on a new phone, reinstall or cleared storage. A contractor's "Followers" list was rebuilt by scanning *the contractor's own browser*, so it only showed people who had followed from that same device. |
| Saved feed posts and liked jobs lived only in localStorage | `savedPostsService.ts`, `JobBoard.tsx` | Same: one device only. |
| Lists were mirrored into shared keys (`screww_saved_contractors`, `screww_saved_feed_posts`) | the same services | On a shared phone, the next account to sign in saw (and merged) the previous account's saves. |
| Contractor availability: the local copy overrode the database | `ContractorDashboard.tsx`, `ContractorProfile.tsx`, `Contractors.tsx` | A contractor who changed availability on another device saw the old value; visitors on a device with an old cached value saw the wrong status. **Plan correction:** availability was already saved in the database (`contractor_profiles.reference_contacts.availability_status`); no new table was needed. |
| Accepted / declined responses were kept in localStorage | `ContractorResponsesModal.tsx` | The homeowner's decision vanished on another device. Phase 3 added `job_interests.status`; the modal now reads it. |
| "Is this user a contractor?" read `user_metadata.role` (editable by the user) and a localStorage profile cache, in 15 places | see list below | UI only (row-level security already enforced access), but the UI could disagree with what the server allows. |

## What changed

### Database: `supabase/migrations/20261210500000_user_state.sql`

| Object | Purpose | Who can do what |
|---|---|---|
| `contractor_follows (follower_id, contractor_id, created_at)` | Follow = save a contractor (one concept in the UI) | Follower: insert as self, delete own, read own. Contractor: reads who follows them. Nobody else reads rows. Cannot follow your own business. |
| `contractor_follower_count(uuid)` | Public count, no names | anon + authenticated |
| `saved_items (user_id, item_type 'post'/'job', item_id, snapshot)` | Saved posts (with a ≤ 16 KB snapshot, because posts live inside profile JSON) and liked jobs | Owner only. Inline `data:` files refused. Job ids must be UUIDs. |
| `enforce_user_row_cap()` trigger | At most 1000 follows and 2000 saved items per account | applies to signed-in users; service role exempt |
| `import_local_user_state(uuid[], jsonb, uuid[])` | One-time import of what a device had saved | SECURITY INVOKER (caller's RLS applies); unknown, own and inline items skipped; at most 500 of each |

`contractor_follower_count` is SECURITY DEFINER and readable by anonymous visitors by design (a public number); it returns only a count. That is the one function without an `auth.uid()` check.

### App

- `src/services/savedContractorsService.ts`, `savedPostsService.ts`, new `savedJobsService.ts`: same function names as before, so pages barely changed. Each change updates the screen first (optimistic, per AGENTS.md), then writes to the database; if the write fails the cache is re-read from the server. localStorage is only a per-user cache.
- `src/services/userStateSync.ts` (`<UserStateSync />` in `App.tsx`): on sign-in, once per user and device, imports the old local lists (`screww_saved_contractors_<uid>`, `screww_followed_contractors_<uid>`, `screww_saved_feed_posts_<uid>`, `screww_liked_projects_<uid>`), then removes the shared mirror keys. After that, and whenever the app returns to the foreground (at most once a minute), it refreshes the caches from the server.
- `followerService.getContractorFollowers()` reads `contractor_follows` plus `public_profiles`. The localStorage and notification scraping is gone.
- Availability: the database value wins everywhere; the local copy is only a fast first paint on the contractor's own dashboard.
- `src/lib/roles.ts` `isContractorAccount(user, role)`: uses the database role from `useAuth`; only while that is still loading does it fall back to the sign-up hint. Used in App, FeedPostComposer, Navbar, RequestCallbackModal, StructuredBriefModal, WriteReviewModal, SwipeNavigationContext, ContractorFollowers, ContractorProfile, Feed, FeedAnalytics, HomeownerDashboard (2), JobBoard, Profile.
- `useAuth.fetchRoleFromDatabase`: an account with a contractor or supplier profile but only a `homeowner` role row now resolves to contractor/supplier (same rule as `resolvePostLoginPath`), so the localStorage guess is no longer needed.
- JobBoard like toast used a heart emoji; changed to thumbs up (AGENTS.md rule 6).

## Known limits (not fixed here)

- Followers recorded before this release exist only on the followers' devices. They appear when each follower next opens the app (the import runs then). Nothing can recover follows from devices that never come back.
- Guests (not signed in) still have a device-only saved list; it is not imported when they sign in, because the old shared key could hold another account's data.
- Availability is still changed by read-modify-write of the whole `reference_contacts` JSON (up to 2 MB, holds feed posts too). Moving feed posts to their own table (follow-up in the final report) removes this.
- Many other `screww_*` localStorage keys remain as caches (profile copies, feed impressions, view counts). They hold no data that exists nowhere else, except feed ranking hints, which are fine to lose.

## How to test

```bash
npx supabase db reset
bash scripts/test-security-local.sh tests/security/phase6-user-state.test.ts   # 7 tests
```

By hand: sign in on two browsers as the same homeowner, save a contractor on one, bring the other to the foreground after a minute (or reload): it shows the save. Sign in as that contractor: Followers lists the homeowner.

## Rollback

App: revert the files listed above. Database (only if the tables must go; this deletes the saved data):

```sql
DROP FUNCTION IF EXISTS public.import_local_user_state(uuid[], jsonb, uuid[]);
DROP FUNCTION IF EXISTS public.contractor_follower_count(uuid);
DROP TABLE IF EXISTS public.saved_items;
DROP TABLE IF EXISTS public.contractor_follows;
DROP FUNCTION IF EXISTS public.enforce_user_row_cap();
```
