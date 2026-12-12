# Phase 7 — One source of truth for the database

| Path | Purpose |
|---|---|
| `supabase/migrations/20261202000000_baseline.sql` | The complete hardened schema (public schema dump, auth trigger, storage buckets and policies). **All future changes are new files in this folder.** |
| `supabase/deploy/2026-12-security-hardening/` | One-time, idempotent scripts that upgrade production to the baseline. Instructions and `migration repair` steps are in its README. |
| `supabase/archive/migrations/` (34 files), `supabase/archive/root-sql/` (11 files) | History only. Never applied again. |
| `supabase/manual/` | Hand-run scripts (dangerous purge, emergency rollbacks). |
| `src/integrations/supabase/types.ts` | Generated: `npx supabase gen types typescript --local --schema public > src/integrations/supabase/types.ts` |

The old migration folder could not build a database. `20240328_create_supplier_materials.sql` ran before the
base schema existed, and `project_requests` was only created by a root script.

**Baseline caveat:** the baseline was generated from a **local reconstruction**: every legacy script in a
worst-case order, then the deploy scripts. It was not generated from production, because the CLI wasn't linked.
After upgrading production, run `npx supabase db dump --schema public -f supabase/live_schema.sql` and diff it
against the baseline. Columns that exist only in production must be added as a new migration.

Default privileges: Supabase grants ALL on new public objects to `anon`/`authenticated`. The baseline clears
that, so column grants and RPC revokes really take effect. It then sets these defaults for future migrations:
- tables: SELECT/INSERT/UPDATE/DELETE for clients (**always enable RLS**), no TRUNCATE/TRIGGER;
- functions: no client EXECUTE unless granted.

## Verification

Both paths pass the full suite (86 tests):
- fresh: `supabase start` applies only the baseline;
- production-like: all legacy scripts, then `supabase/deploy/*`.

As a negative control, the same suite against the **unpatched** legacy database: 40 failures, 30 skipped.
The anonymous purge call succeeded (it wiped the local DB). Signing up with `role=admin` produced an admin.
`delete_user_account` failed even for self. Anonymous storage uploads, cross-user review/job edits and
self-verification all succeeded.

## CI — `.github/workflows/ci.yml`

- `checks`: `npm ci`, lint, app typecheck, strict typecheck of Netlify functions, unit tests, build, and a scan
  of `dist/` for secret-looking strings.
- `security`: starts local Supabase from the migrations, runs `npm run test:security`, and fails if
  `types.ts` is out of date.
