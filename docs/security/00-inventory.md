# Phase 0 — Security Inventory (2026-12-02)

Source: the SQL files in this repo. **The live database was NOT dumped** (no CLI link / DB password
available to the agent, and production must not be touched). Every finding below is "what the repo
says"; the live DB is some unknown subset of these scripts. All hardening migrations are therefore
written to be correct regardless of which scripts were run (they drop *all* policies on a table and
recreate a known set, rather than dropping by name).

To get the real state, run (you, not the agent):

```bash
npx supabase login
npx supabase link --project-ref fulsknlolavjzutgafpr
npx supabase db dump --schema public,storage -f supabase/live_schema.sql
```

## Which project is production?

| Place | Project ref |
|---|---|
| `.env` (`VITE_SUPABASE_URL`) | `fulsknlolavjzutgafpr` |
| hardcoded fallback in `netlify/functions/send-sms-otp.ts`, `supabase/functions/send-sms-otp` | `fulsknlolavjzutgafpr` |
| "run this in the dashboard" comments in root SQL files | `fulsknlolavjzutgafpr` |
| `supabase/config.toml` `project_id` | `exxhpzetfluoacelslig` |

**Assumed production = `fulsknlolavjzutgafpr`.** `config.toml`'s `project_id` is only the local Docker
stack name and does not link to any remote project. Confirm this.

## SQL files

Applied automatically by `supabase db push` / `supabase start` = files in `supabase/migrations/` whose name
matches `<digits>_name.sql`. `COMBINED_20261104_BACKEND_FIXES.sql` and `ensure_contractor_uploads_bucket.sql`
do **not** match and are silently skipped by the CLI (they were presumably pasted into the SQL editor).
The 13 root `*.sql` files were all pasted manually.

| File | What it does | Conflicts with / notes |
|---|---|---|
| migrations/20240328_create_supplier_materials | `supplier_materials` + public read | dated before the base schema (20260325) — fails on a fresh DB if it references later tables |
| migrations/20240329_add_portfolio_to_profiles | owner-update policies on profiles/contractor/supplier | superseded by many later files |
| migrations/20240329_create_supplier_requests | `supplier_requests`, **INSERT WITH CHECK (true)** | |
| migrations/20240330_create_contractor_reviews | `contractor_reviews` (DROP TABLE IF EXISTS first!) | destructive if re-run; reopened by fix_rls_security.sql |
| migrations/20240330_create_contractor_storage | `contractor-uploads` bucket policies | replaced by ensure_contractor_uploads_bucket.sql |
| migrations/20240401_optimize_supplier_performance | rewrites supplier policies | |
| migrations/20240402_create_supplier_reviews | `supplier_reviews` | |
| migrations/20260325163035_… | **base schema**: profiles, user_roles, contractor_profiles, portfolio, trust scores, `has_role`, `handle_new_user`, storage policies | `handle_new_user` redefined 7× later |
| migrations/20260326171758/171826/171850 | admin policies, `suspicious_activity_log` | |
| migrations/20260329_update_handle_new_user | `handle_new_user` (role from signup metadata) | |
| migrations/20260330_add_contractor_details | `handle_new_user` + contractor KYC columns (aadhar_number…) | |
| migrations/20260330_fix_trigger_final | `handle_new_user` | |
| migrations/20260330/0402/0403/0404 small ALTERs | supplier/project_requests columns | |
| migrations/20260524_update_trigger_approval | `handle_new_user` (auto-approve) | |
| migrations/20260820_create_job_posts | `job_posts`, `job_interests`, interest-count trigger (SECURITY DEFINER, no search_path) | job_interests reopened by fix_job_interests_rls.sql |
| migrations/20260824_create_notifications_and_analytics | `notifications` (insert WITH CHECK true), `profile_views` | reopened by fix_rls_security.sql |
| migrations/20261031_make_admin_7032964717 | grants admin by phone number | duplicated in root make_admin_7032964717.sql |
| migrations/20261101_create_contractor_project_experiences | table + view | |
| migrations/20261102_enhance_reset_password | **`reset_user_password_by_identifier(text,text)` → anon. Resets any password, no OTP.** | also in fix_rls_security.sql |
| migrations/20261104_create_otp_verifications_and_secure_reset | `otp_verifications`, `record_otp_verification`/`verify_otp_code`/3-arg reset → anon; **"Users can update own role" without role check** | duplicated in COMBINED_… |
| migrations/20261104_dpdp_user_privacy_and_deletion | notifications/support policies, `delete_user_account` | |
| migrations/20261114_secure_otp_verifications | drops anon OTP read; re-grants OTP RPCs to anon | |
| migrations/20261114_secure_roles_and_profiles | fixes role escalation; restricts profiles read | **undone 3 days later** by 20261117 |
| migrations/20261117_allow_phone_lookup_and_session_restore | **profiles world-readable** (email, phone of everyone) | |
| migrations/COMBINED_20261104_BACKEND_FIXES (skipped by CLI) | copy of the 20261104 files | |
| migrations/ensure_contractor_uploads_bucket (skipped by CLI) | **anon INSERT/UPDATE on contractor-uploads; any authed user DELETE** | |
| add_supplier_schema.sql | supplier_profiles/products/orders | |
| clean_launch_data.sql | **`purge_test_launch_data()` granted to anon — wipes all tables and auth.users**; **anon storage DELETE policy** | |
| create_otp_table.sql | otp table with **RLS DISABLED** | |
| fix_account_phone_number.sql | one-off data fix | |
| fix_admin_bug.sql | admin read roles policy | |
| fix_contractor_persistence_and_profiles.sql | **anon UPDATE/INSERT on every contractor_profiles and profiles row; anon ALL on contractor_portfolio**; `save_contractor_profile_direct(p_user_id…)` → anon (edits any contractor, confirms email); `handle_new_user` auto-confirms email | |
| fix_job_interests_rls.sql | **job_interests: anon select/insert/delete all, GRANT ALL to anon** | |
| fix_relationship.sql | FK fix | |
| fix_rls_security.sql | **notifications: anon select/update/delete all; reviews: anon update/delete all; job_posts/project_requests UPDATE/DELETE `… OR homeowner_id IS NOT NULL` (= almost any row); profiles + contractor_profiles world-readable; 2-arg reset → anon** | |
| fix_supplier_visibility.sql / fix_visibility.sql | public read policies | |
| make_admin_7032964717.sql | admin by phone, `handle_new_user` hardcodes admin phone | |
| setup_database.sql | copy of the base schema | |

## SECURITY DEFINER functions

| Function | Granted to | Checks `auth.uid()`? | Verdict |
|---|---|---|---|
| `purge_test_launch_data()` | anon, authenticated | no | **P0 — anyone can wipe the DB** |
| `reset_user_password_by_identifier(text,text)` | anon, authenticated | no | **P0 — anyone can reset any password** |
| `reset_user_password_by_identifier(text,text,text)` | anon, authenticated | only as an alternative to OTP | **P0** — OTP can be planted via `record_otp_verification` |
| `record_otp_verification(text,text)` | anon, authenticated | no | **P0** — caller chooses the OTP for any phone/email |
| `verify_otp_code(text,text)` | anon, authenticated | no | brute-forceable (no attempt limit), marks OTP verified |
| `save_contractor_profile_direct(uuid,…)` | anon, authenticated | no | **P0** — edit any contractor, confirm any email |
| `delete_user_account(uuid)` | authenticated | yes (self or admin) | OK, but `search_path` not empty |
| `handle_new_user()` (trigger) | trigger only | n/a | **P0** — role taken from signup metadata ⇒ `role: "admin"` at signup ⇒ admin |
| `has_role(uuid, app_role)` | PUBLIC (default) | n/a | OK (read-only), `search_path = public` |
| `update_job_interested_count()` (trigger) | trigger | n/a | no `search_path` set |

Supabase **Edge Functions** (in `supabase/functions/`, not used by the frontend):

| Function | Problem |
|---|---|
| `send-sms-otp` | accepts caller-chosen `otp`, stores it with service role; hardcoded Fast2SMS key fallback |
| `update-user-password` | resets password for any `user_id` given an OTP in `otp_verifications` (plantable via the above); `.or()` filter injection |
| `send-email-otp` | stores plaintext OTP, lists 1000 users per request, reveals account existence |
| `check-suspicious-activity` | requires auth; trusts client-supplied IP. Low risk. |

## Policies with `USING (true)` / `WITH CHECK (true)`

| Table | Policy | Cmd | Roles | Source |
|---|---|---|---|---|
| contractor_profiles | Anyone can read contractor profiles | SELECT | public | fix_contractor_persistence, fix_rls_security |
| contractor_profiles | **Anyone can update contractor profiles** | UPDATE | public | fix_contractor_persistence |
| contractor_profiles | **Anyone can insert contractor profiles** | INSERT | public | fix_contractor_persistence |
| profiles | Public can read profiles / Anyone can read basic profiles | SELECT | public/anon | 20261117, fix_rls_security, base |
| profiles | **Public can update profiles** | UPDATE | public | fix_contractor_persistence |
| contractor_portfolio | **Public can manage portfolio** | ALL | public | fix_contractor_persistence |
| contractor_portfolio | Public can read portfolio | SELECT | public | |
| job_interests | **insert / select / delete** | public | fix_job_interests_rls |
| job_posts | Anyone can insert job posts; read all (incl. `homeowner_phone`) | INSERT/SELECT | public | fix_rls_security |
| project_requests | Anyone can insert project requests | INSERT | public | fix_rls_security |
| contractor_reviews | **insert / update / delete** all; read all | public | fix_rls_security |
| notifications | **insert / select / update / delete** all | public | fix_rls_security |
| notifications | Authenticated users can insert notifications | INSERT | authenticated | 20260824 |
| profile_views | insert, select all | public | fix_rls_security |
| trust_score_components | read all | public | base |
| supplier_materials, supplier_reviews | read all | public | 2024 migrations |
| supplier_requests | Anyone can insert a request | INSERT | public | 20240329 |
| suspicious_activity_log | System can insert (later replaced) | INSERT | authenticated | 20260326 |
| contractor_project_experiences | read non-private | SELECT | public | 20261101 |
| otp_verifications | service role full access | ALL | service_role | fine (service_role bypasses RLS anyway) |
| storage.objects | **Universal Upload/Update Access (anon)**, Authenticated Delete (any object), **Allow Full Storage Delete (anon)** | | | ensure_contractor_uploads_bucket, clean_launch_data |

## Additional findings not in the original review

1. **Signup privilege escalation**: every `handle_new_user` version casts `raw_user_meta_data->>'role'` to
   `app_role`. Calling `supabase.auth.signUp({..., options:{data:{role:"admin"}}})` with the public anon key
   creates an admin.
2. **Client-side fake sessions**: `Auth.tsx`/`AuthModal.tsx` call `setAuthenticatedUser()` with a hand-built
   user object after OTP or on `email_not_confirmed`; `useAuth` restores it from
   `localStorage.screww_custom_user` with no Supabase session. All DB calls then run as `anon`, which is
   why so many policies were opened to `public`.
3. Signup falls back to `crypto.randomUUID()` as the user id when `signUp` fails, and then upserts a
   `profiles` row for that id (possible because profiles UPDATE/INSERT was open).
4. `AdminDashboard` admin gate trusts phone/email strings (`AUTHORIZED_ADMIN_PHONES`), not `user_roles`.
5. Hardcoded Fast2SMS API key in `netlify/functions/send-sms-otp.ts` and `supabase/functions/send-sms-otp`.
6. `fix_contractor_persistence_and_profiles.sql` confirms every unconfirmed email in `auth.users`.
7. Lint baseline: 233 errors / 53 warnings before any change (213 are empty `catch {}` blocks).
