# One-time production upgrade (security hardening, December 2026)

Production (`fulsknlolavjzutgafpr`) was built by pasting many scripts into the SQL editor. These files
bring **any** such database to the hardened state, and are idempotent. They were tested on a local database
that had every legacy script applied (`scripts/db/build-legacy-local.sh`), then checked with
`npm run test:security` (86 attack tests).

New environments do **not** use these files. They apply `supabase/migrations/20261202000000_baseline.sql`.

## Order

| # | File | Breaks until the matching frontend is deployed |
|---|---|---|
| 1 | `20261202100000_p0_emergency_lockdown.sql` | forgot-password, contractor save RPC, fake-session users |
| 2 | `20261202200000_phase2_server_side_auth.sql` | old app versions' OTP |
| 3 | `20261202300000_phase3_data_exposure.sql` | old frontend's `select("*")` on job_posts/suppliers, public profile reads |
| 4 | `20261202400000_phase4_storage.sql` | old frontend uploads outside `<uid>/` |
| 5 | `20261202500000_phase5_feed_interactions.sql` | nothing |
| 6 | `20261202600000_phase7_default_privileges.sql` | nothing |

## Procedure

1. **Backup**: Dashboard → Database → Backups (or `supabase db dump` with data).
2. Set the Netlify environment variables (`docs/security/02-auth.md`) and **rotate the Fast2SMS key**.
3. Deploy step 1 **immediately**. It closes the "anyone can wipe the database / reset any password" holes, and the
   breakage it causes is accepted.
4. Deploy the frontend from this branch together with steps 2–6, in one maintenance window:
   ```bash
   npx supabase link --project-ref fulsknlolavjzutgafpr
   for f in supabase/deploy/2026-12-security-hardening/2026120*.sql; do
     psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f "$f" || break
   done
   ```
   (or paste each file into the SQL editor in order).
5. Record the baseline as applied, so future `supabase db push` only applies new migrations:
   ```bash
   npx supabase migration list            # see what the remote history contains
   npx supabase migration repair --status reverted <every old version listed as remote-only>
   npx supabase migration repair --status applied 20261202000000
   ```
6. Run `node scripts/storage/move-kyc-files.mjs` (dry run first) — see `docs/security/04-storage.md`.
7. Dashboard: disable "Allow new users to sign up" (Auth → Providers → Email) and delete the edge functions
   `send-sms-otp`, `update-user-password`, `send-email-otp`.
8. Verify: `SELECT user_id FROM public.user_roles WHERE role = 'admin';` shows only people you know.
   Optionally `npx supabase db dump --schema public -f supabase/live_schema.sql` and diff it against the baseline.
