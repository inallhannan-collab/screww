# Phase 5: database integrity, limits, backups

Migration: `supabase/migrations/20261210400000_integrity_and_maintenance.sql`. Tests: `tests/security/phase5-integrity.test.ts`.

## What changed

| Area | Change |
|---|---|
| `updated_at` | One trigger (`set_updated_at`) on every table with the column. 11 tables had none, so the value never changed after insert. |
| Constraints | Length and range checks on profiles, job posts, contractor profiles (years 0–80, prices ≥ 0, `reference_contacts` ≤ 2 MB), reviews, requests, tickets, orders and notifications. Added `NOT VALID` first. Any that existing production rows break stays `NOT VALID` (the deploy reports a NOTICE). New writes are always checked. |
| Self-reviews | A contractor or supplier cannot review their own business. |
| Indexes | Every foreign key now has a covering index (Advisor: 22 → 0), plus the hot paths (open jobs by date, notifications per user by date, views per profile by date). |
| Audit log | `audit_log` (admins read, nobody writes directly) records role grants and removals, approval and verification changes, blocks, email changes, KYC changes, verified phones and `app_config` edits. It stores who, when, and old → new for those columns only. |
| Write limits | Per user, in the database: 10 project posts a day, 30 requests a day, 10 reviews a day, 60 comments an hour, 10 support tickets a day, 30 orders a day. Admins and the service role are exempt. Together with the Phase 2 and Phase 3 limits, this covers every form an attacker could script. |
| Profile views | The viewer's name, role and the profile owner come from the server (they used to come from the client, so anyone could post "Call 98… for leads" as a viewer name). Repeat views within 30 minutes are dropped; anonymous views are counted once per IP per 30 minutes. |
| `app_config` | Public settings: `min_supported_app_version`, `latest_app_version`, `maintenance_message`. Admins edit them in the table editor. The `health` function reads it. |
| Housekeeping | `run_housekeeping()` runs daily at 03:17 UTC via **pg_cron** (free). It deletes rate-limit events older than 2 days, read notifications older than 120 days, all notifications older than a year, profile views older than 400 days, resolved flags older than a year, and audit rows older than 2 years. |
| RLS speed | Every policy in `public` and `storage` now calls `auth.uid()` once per query instead of once per row (Advisor `auth_rls_initplan`: 75 → 0). |

Security Advisor (local, splinter) after Phases 3–5: **0 errors**. Remaining warnings:
- `authenticated_security_definer_function_executable` (13): the intended RPCs, each checking `auth.uid()`.
- `multiple_permissive_policies` (57): performance only, small at this size. The usual cause is "admins manage all" next to an owner policy. Merging them is a later clean-up.
- `unused_index`: meaningless on a database without traffic.

## Backups and keep-alive (free)

`.github/workflows/maintenance.yml`:
- **Daily keep-alive:** calls `/functions/v1/health`, which queries the database. Free projects pause after 7 days without activity.
- **Daily backup:** `supabase db dump` (roles, schema, data), tarred, **encrypted with AES-256** (`BACKUP_PASSPHRASE`), and kept as a workflow artifact for 14 days. The free plan has no downloadable backups, so this is the only off-site copy.
- **Weekly storage report:** lists unreferenced files. Deleting them is a manual run ("Run workflow" → `storage-cleanup`).

GitHub turns off scheduled workflows in repositories with no commits for 60 days. The uptime monitor (Phase 9) is the second keep-alive.

Restore a backup:
```bash
gpg --decrypt screww-db-YYYYMMDD-HHMM.tar.gz.gpg | tar -xz        # asks for BACKUP_PASSPHRASE
psql "$TARGET_DB_URL" -v ON_ERROR_STOP=1 -f backup/roles.sql -f backup/schema.sql \
  -c 'SET session_replication_role = replica' -f backup/data.sql
```
Restore into a **new** project or a local stack (`npx supabase start`), never straight over production.

## Manual steps
1. GitHub → Settings → Secrets and variables → Actions → add `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_DB_URL` (Dashboard → Connect → Session pooler; it includes the DB password) and `BACKUP_PASSPHRASE` (for example `openssl rand -base64 32`). Keep a copy of the passphrase in your password manager: without it the backups cannot be opened.
2. Actions → Maintenance → Run workflow → `backup`. Download the artifact once and test a restore into a local stack.
3. If the migration's NOTICE says pg_cron is unavailable: Dashboard → Database → Extensions → enable `pg_cron`, then run `SELECT cron.schedule('screww-housekeeping', '17 3 * * *', 'SELECT public.run_housekeeping()');`.
4. After deploy, run `SELECT conrelid::regclass, conname FROM pg_constraint WHERE NOT convalidated;` to see which constraints old data breaks. Fix those rows, then run `ALTER TABLE … VALIDATE CONSTRAINT …`.

## Roll back
Every object has its own name: `DROP TRIGGER write_limit ON <table>`, `DROP TRIGGER audit ON <table>`, `DROP TRIGGER profile_views_before_insert ON public.profile_views`, `ALTER TABLE … DROP CONSTRAINT <name>`, `SELECT cron.unschedule('screww-housekeeping')`. Indexes and `updated_at` triggers are harmless to keep. Do not drop `app_config` while `health` is deployed.
