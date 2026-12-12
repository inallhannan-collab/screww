# Phase 3: data access (RLS, grants, views)

## What changed (`supabase/migrations/20261210200000_rls_tightening.sql`)

| Finding (checked against the schema and tested locally) | Severity | Fix |
|---|---|---|
| `public_contractor_project_experiences` is a SECURITY DEFINER, auto-updatable view with INSERT/UPDATE/DELETE granted to `anon`. Anyone with the public key could edit or delete every contractor's project history (reproduced locally). **The plan did not list this.** | Critical | Read-only, `security_invoker = true`. Standalone fix for production: `supabase/deploy/2026-12-free-hardening/00_emergency_experiences_view.sql` |
| `GRANT ALL ON job_interests TO PUBLIC` | High | Revoked; `authenticated` gets SELECT/INSERT/DELETE only |
| A homeowner's phone was shared with any contractor who clicked "interested", so one account could collect every number | High | Shared only after the homeowner **accepts** (`job_interests.status`, `respond_to_job_interest()`); only contractors/suppliers can show interest, on open jobs, up to 40 a day |
| `create_notification` let anyone signed in send any professional a message with any link (phishing) | Medium | In-app links only (`/path`), type and size limits, 300/hour per sender and 60/hour per sender→recipient (dropped quietly beyond that) |
| `project_requests` "parties update" allowed any column. Approvals live as text markers in `description`, so a contractor could write "[APPROVED_BY_HOMEOWNER]" or set `completed` | Medium | Trigger `project_requests_guard`: each side adds only its own markers, only the client confirms completion, the parties never change, and contractors cannot edit the client's contact details |
| `public_profiles` SECURITY DEFINER view (Security Advisor ERROR) | Advisor | Now a table synced by trigger, read-only for clients, with foreign keys so `profiles:public_profiles(...)` embeds keep working |
| `has_role()` executable by `anon`; `update_updated_at_column()` mutable search_path | Advisor | Fixed; the two public policies that called `has_role` were rewritten without it |

Frontend: the job card says "Number shared on acceptance". The homeowner's Accept/Decline buttons call `respond_to_job_interest`. Contractors no longer see "Completed" for client projects; they use "Request completion".

## Security Advisor (run locally with Supabase's open-source `splinter` rules)

| Lint | Count | Status |
|---|---|---|
| security_definer_view | 2 → 0 | fixed |
| function_search_path_mutable | 1 → 0 | fixed |
| anon_security_definer_function_executable | 1 → 0 | fixed |
| authenticated_security_definer_function_executable | 11 | **Accepted by design.** These are the RPCs the app calls (`get_job_contacts`, `create_notification`, `respond_to_job_interest`, `delete_user_account`, `is_admin`, `has_role`, `save_contractor_profile_direct`, ...). Each checks `auth.uid()` inside, has `search_path = ''` and is covered by attack tests |
| rls_enabled_no_policy (`auth_rate_events`) | 1 | Accepted: service-role only on purpose |
| auth_rls_initplan, unindexed_foreign_keys, multiple_permissive_policies | 75 / 22 / 53 | Performance. The first two are handled in Phase 5 |

To run the same check yourself (read-only):
```bash
curl -fsSL https://raw.githubusercontent.com/supabase/splinter/main/splinter.sql -o /tmp/splinter.sql
{ echo "BEGIN;"; cat /tmp/splinter.sql; echo "; ROLLBACK;"; } | psql "$DB_URL" -A -F '|' -t | cut -d'|' -f1,3,7
```
On production, use Dashboard → Advisors → Security Advisor instead.

## Who can do what (local database after this migration)

R = read, I = insert, U = update, D = delete. "Signed in" is the grant. RLS policies then limit it to rows the user owns, except where a policy says "public read". Hidden columns cannot be selected through the API at all.

| Table | RLS | anon | signed in | Hidden columns | Policies |
|---|---|---|---|---|---|
| `auth_rate_events` | on | - | - |  | (none) |
| `contractor_kyc` | on | - | RIUD |  | contractor_kyc: admins manage all [ALL]<br> contractor_kyc: owner inserts [INSERT]<br> contractor_kyc: owner reads [SELECT]<br> contractor_kyc: owner updates [UPDATE] |
| `contractor_portfolio` | on | R | RIUD |  | contractor_portfolio: admins manage all [ALL]<br> contractor_portfolio: owner manages [ALL]<br> contractor_portfolio: public read [SELECT] |
| `contractor_profiles` | on | R | RIUD |  | contractor_profiles: admins manage all [ALL]<br> contractor_profiles: insert own [INSERT]<br> contractor_profiles: public read (display data only) [SELECT]<br> contractor_profiles: update own [UPDATE] |
| `contractor_project_experiences` | on | R | RIUD | `client_phone` | experiences: admins manage all [ALL]<br> experiences: owner manages [ALL]<br> experiences: public read (client phone is column-protected) [SELECT] |
| `contractor_reviews` | on | R | RIUD |  | contractor_reviews: admins manage all [ALL]<br> contractor_reviews: delete own [DELETE]<br> contractor_reviews: insert own [INSERT]<br> contractor_reviews: public read [SELECT]<br> contractor_reviews: update own [UPDATE] |
| `feed_post_comments` | on | R | RIUD |  | feed_post_comments: author, post owner or admin deletes [DELETE]<br> feed_post_comments: comment as yourself [INSERT]<br> feed_post_comments: edit own [UPDATE]<br> feed_post_comments: public read [SELECT] |
| `feed_post_likes` | on | R | RIUD |  | feed_post_likes: like as yourself [INSERT]<br> feed_post_likes: public read [SELECT]<br> feed_post_likes: unlike your own [DELETE] |
| `job_interests` | on | - | RID |  | job_interests: admins manage all [ALL]<br> job_interests: contractor expresses interest [INSERT]<br> job_interests: contractor reads own [SELECT]<br> job_interests: contractor withdraws [DELETE]<br> job_interests: job owner reads interests on own jobs [SELECT] |
| `job_posts` | on | R | RIUD | `homeowner_phone` | job_posts: admins manage all [ALL]<br> job_posts: delete own [DELETE]<br> job_posts: insert own [INSERT]<br> job_posts: public read (contact phone is column-protected) [SELECT]<br> job_posts: update own [UPDATE] |
| `notifications` | on | - | RUD |  | notifications: admins update [UPDATE]<br> notifications: delete own [DELETE]<br> notifications: read own [SELECT]<br> notifications: update own [UPDATE] |
| `profile_views` | on | RI | RI |  | profile_views: owner reads [SELECT]<br> profile_views: record a view as yourself [INSERT] |
| `profiles` | on | - | RIUD |  | profiles: admins manage all [ALL]<br> profiles: insert own [INSERT]<br> profiles: read own [SELECT]<br> profiles: update own [UPDATE] |
| `project_requests` | on | - | RIUD |  | project_requests: admins manage all [ALL]<br> project_requests: homeowner creates [INSERT]<br> project_requests: homeowner deletes [DELETE]<br> project_requests: parties read [SELECT]<br> project_requests: parties update [UPDATE] |
| `public_profiles` | on | R | R |  | public_profiles: anyone reads [SELECT] |
| `supplier_materials` | on | R | RIUD |  | Anyone can view supplier materials [SELECT]<br> Suppliers can manage their own materials [ALL] |
| `supplier_orders` | on | - | RIUD |  | supplier_orders: customer creates own [INSERT]<br> supplier_orders: parties read [SELECT]<br> supplier_orders: parties update [UPDATE] |
| `supplier_products` | on | R | RIUD |  | Suppliers can manage own products [ALL]<br> supplier_products: admins manage all [ALL]<br> supplier_products: public read approved [SELECT] |
| `supplier_profiles` | on | R | RIUD | `verification_docs_url` | supplier_profiles: admins manage all [ALL]<br> supplier_profiles: owner deletes [DELETE]<br> supplier_profiles: owner inserts [INSERT]<br> supplier_profiles: owner updates [UPDATE]<br> supplier_profiles: public read approved [SELECT] |
| `supplier_requests` | on | - | RIUD |  | supplier_requests: admins manage all [ALL]<br> supplier_requests: customer creates own [INSERT]<br> supplier_requests: customer reads own [SELECT]<br> supplier_requests: supplier reads own [SELECT]<br> supplier_requests: supplier updates own [UPDATE] |
| `supplier_reviews` | on | R | RIUD |  | supplier_reviews: admins manage all [ALL]<br> supplier_reviews: author deletes [DELETE]<br> supplier_reviews: author inserts [INSERT]<br> supplier_reviews: author updates [UPDATE]<br> supplier_reviews: public read [SELECT] |
| `support_tickets` | on | - | RIUD |  | support_tickets: admins manage all [ALL]<br> support_tickets: create own [INSERT]<br> support_tickets: read own [SELECT] |
| `suspicious_activity_log` | on | - | RIUD |  | suspicious_activity: admins manage [ALL]<br> suspicious_activity: log own [INSERT] |
| `trust_score_components` | on | R | RIUD |  | trust_scores: admins manage [ALL]<br> trust_scores: public read [SELECT] |
| `user_roles` | on | - | RIUD |  | user_roles: admins manage all [ALL]<br> user_roles: insert own non-admin role [INSERT]<br> user_roles: read own or admin [SELECT]<br> user_roles: update own non-admin role [UPDATE] |
| `verified_phones` | on | - | RD |  | verified_phones: delete own [DELETE]<br> verified_phones: read own [SELECT] |

## How to test

```bash
bash scripts/test-security-local.sh     # 101 tests; Phase 3 = phase3-rls + phase3b-tightening
```
By hand, after deploying:
1. As a contractor, show interest in a job. The card says "Number shared once accepted" and shows no phone.
2. As the homeowner, open the responses and Accept. The contractor's card now shows the number and "Call Client".
3. `curl -X PATCH "$SUPABASE_URL/rest/v1/public_contractor_project_experiences?id=eq.<any id>" -H "apikey: $ANON" -H "Content-Type: application/json" -d '{"project_title":"x"}'` must return 401/403, not 204.

## Roll back

Each section of the migration is independent. Going back means re-running the old definitions from `supabase/migrations/20261202000000_baseline.sql`: `get_job_contact(s)`, `create_notification`, the two supplier policies, and `DROP TRIGGER project_requests_guard`. **Do not roll back section 5 (the view).** To turn `public_profiles` back into a view: `DROP TABLE public.public_profiles CASCADE;` (this drops the four `*_public_fkey` constraints), then re-create the view from the baseline.
