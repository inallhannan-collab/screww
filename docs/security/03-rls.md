# Phase 3 — Data exposure & RLS

Migration: `supabase/migrations/20261202300000_phase3_data_exposure.sql`
Tests: `tests/security/phase3-rls.test.ts` (plus phase 1 and phase 2), run with `npm run test:security` against a local stack.

## What changed

| Data | Before | Now |
|---|---|---|
| `profiles` (email, phone, location, flags) | world-readable (anon) | owner + admins. Others use the `public_profiles` view (id, full_name, avatar_url, created_at) |
| Aadhaar, ID document URL, business registration, reference details | public columns on `contractor_profiles` | `contractor_kyc` table, owner + admins only (data migrated, columns dropped) |
| Contractor phones in `reference_contacts` (`phone`, `additional_phones`, …) | public JSON | a trigger moves private keys into `contractor_kyc` on every write |
| Contractor business phone | `profiles.phone` (public) | `get_contractor_contact(id)`: signed-in users only, never for blocked or rejected contractors |
| `job_posts.homeowner_phone` | public | not selectable (column grant). `get_job_contact(s)` returns it to the owner, admins, and contractors who expressed interest |
| `contractor_project_experiences.client_phone` | public, hidden only by the client | not selectable. The owner reads it via `get_my_experience_client_phones()` |
| `supplier_profiles.verification_docs_url` | public | not selectable. The owner reads it via `get_my_supplier_docs_url()` |
| `save_contractor_profile_direct` | took `p_user_id`, granted to anon, confirmed emails | uses `auth.uid()`, authenticated only, no `auth.users` writes |
| notifications | anyone could insert (and in some DBs read/update/delete) | read/update/delete own. Insert only via `create_notification()`, which checks the sender is related to the recipient |

## Every remaining public / always-true policy

| Table | Policy | Why it is acceptable |
|---|---|---|
| `contractor_profiles` | public SELECT | Holds display data only after the KYC split (name, trade, bio, areas, pricing, feed posts). |
| `contractor_portfolio` | public SELECT | Portfolio photos are meant to be public. |
| `contractor_reviews`, `supplier_reviews` | public SELECT | Reviews are public by design. Writes are author-only. |
| `job_posts` | public SELECT (minus `homeowner_phone`) | The job board is public. The contact phone is column-protected. |
| `contractor_project_experiences` | public SELECT (minus `client_phone`) | Shown on contractor profiles. |
| `supplier_profiles` | SELECT where `approval_status = 'approved'` | Public business listings (business phone included). Docs column is protected. |
| `supplier_materials`, `supplier_products` | public / approved SELECT | Catalogue. |
| `trust_score_components` | public SELECT | Scores are shown on profiles. Admin-only writes. |
| `profile_views` | INSERT by anon/authenticated **as themselves** (`viewer_id` NULL or own) | Anonymous visits are counted. Only the profile owner can read them. |
| `public_profiles` (view) | SELECT for anon/authenticated | Exposes only id, name, avatar, created_at. |

Fixed rather than justified: `project_requests` "Anyone can insert" (now homeowner = self), `supplier_requests`
"Anyone can insert a request" (now customer = self), `suspicious_activity_log` (log own only), `support_tickets`
(the DPDP policy `OR auth.uid() IS NOT NULL` is gone), and every `… OR homeowner_id IS NOT NULL` read/update policy.

## Behaviour changes you will notice

- Contractor phone numbers show only to signed-in users. Contractor listing cards say "View profile to call".
- A homeowner's opt-in contact phone on a job is shown to contractors **after they tap "I'm interested"**.
  The plan asked for "only after the homeowner accepts". That model doesn't exist in the schema (acceptance
  lives in `project_requests`, matched by title), so interest is the gate for now. To make it stricter,
  change the `EXISTS (… job_interests …)` clause in `get_job_contact(s)`.
- Followers lists no longer show followers' email or location.
- Contractor onboarding no longer sets `verification_level`, `is_verified` or `approval_status`
  (admin-only, enforced by trigger). New contractors are still created `approved` as before.
- Likes and comments on **another** contractor's post are not saved to the database. They used to be saved by
  rewriting that contractor's whole `reference_contacts`, which let anyone overwrite anyone's posts. Phase 5
  adds proper tables.

## Rollback

`supabase/manual/rollback/phase3.sql` restores the KYC columns from `contractor_kyc` and the previous
(permissive) read policies. **Only use it in an emergency**: it re-exposes personal data.
