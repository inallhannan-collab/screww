# Production upgrade: free-tier hardening (December 2026)

Order of operations for `fulsknlolavjzutgafpr`. Full click-by-click steps: `docs/hardening/MANUAL_STEPS.md`.
Nothing here was run against production by the developer; you run it.

## 0. Now, on its own

`00_emergency_experiences_view.sql`: closes a hole where anyone with the public key could edit or delete every
contractor's project history through a view (`docs/hardening/03-rls.md`). Safe with the current frontend.
Paste into SQL Editor, run, and check that the last query shows `false | false`.

## 1. Prerequisite: bring production level with the baseline

Checked on 13 December 2026 against a schema dump of production: the remote migration history is **empty**
(production was built in the SQL editor) and none of the December hardening is applied. The sequence below
was rehearsed on a local copy of that schema: every step succeeded, all security tests passed on the
result, and the result matches a fresh build from `supabase/migrations/` except for two harmless extras
(`supplier_materials.category`, and the `rls_auto_enable()` event-trigger function).

In the SQL Editor, paste each file and run it, in this order. If a file stops with an error, stop there.
1. `00_emergency_experiences_view.sql` (this folder), if it has not been run yet.
2. The six files in `supabase/deploy/2026-12-security-hardening/`, in filename order. Skip that README's
   step 7 (turning off sign-ups): sign-up now goes through Supabase Auth.
3. `01_bridge_to_baseline.sql` (this folder): adds the one column production never got
   (`job_posts.visibility`). Without it `db push` stops half-way, at `integrity_and_maintenance`.
4. Record the baseline as applied (it changes only the migration history, no tables):
   ```bash
   npx supabase migration repair --status applied 20261202000000
   ```
   Do not mark anything else. The older migrations are in `supabase/archive/` and are not pushed.

## 2. One maintenance window: database, Edge Functions and frontend together

1. Backup (Dashboard → Database → Backups, or the `maintenance.yml` backup job).
2. Auth settings, SMTP, Google, Turnstile site key, Netlify env: MANUAL_STEPS A1–A8.
3. Edge Functions: MANUAL_STEPS A9 (`phone-login`, `health`; `send-push` later in B1).
4. Migrations:
   ```bash
   npx supabase link --project-ref fulsknlolavjzutgafpr
   npx supabase db push --dry-run   # must list exactly these eight; 20261202000000_baseline in the list
   #                                   means step 1.4 is missing:
   #   20261203000000_admins_update_notifications
   #   20261210100000_free_auth
   #   20261210200000_rls_tightening
   #   20261210300000_storage_limits
   #   20261210400000_integrity_and_maintenance
   #   20261210500000_user_state
   #   20261210600000_app_platform
   #   20261212000000_bug_reports
   npx supabase db push
   ```
5. Deploy the frontend from this branch (Netlify), then turn on captcha (A7 step 4).
6. Ship the Android build (section C of MANUAL_STEPS) and, once it is live, set `min_supported_app_version`.

## What breaks if the frontend is not deployed in the same window

| Migration | Old frontend / old APK effect |
|---|---|
| free_auth | SMS OTP and the `/api/auth-*` Netlify functions stop working (they are removed). |
| rls_tightening | Old job board shows phone numbers only after acceptance (intended); old "Completed" button fails for professionals (intended). |
| storage_limits | Base64 images inside rows are refused; old builds that fall back to base64 get an error instead. |
| integrity_and_maintenance | Values outside the new ranges are refused; daily write limits apply. |
| user_state, app_platform | Nothing breaks; old builds simply do not use the new tables. |
| bug_reports | Nothing breaks. Old builds' bug reports that reach `support_tickets` show in the admin Bugs tab; a new ticket always starts open. |

## Rollback

Each `docs/hardening/0X-*.md` has a rollback section. Restoring the backup from step 1 undoes everything
(and loses writes made since).
