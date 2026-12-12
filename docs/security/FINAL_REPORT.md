# Security hardening — final report (branch `security-hardening`, 2026-12-02)

Verification on the final commit:
- lint: 0 errors (233 before);
- `tsc` strict: 0 errors, for the app and the Netlify functions;
- unit tests: 47;
- build: passes;
- security tests: **86/86** against a fresh baseline DB and against a legacy-reconstructed DB with the deploy
  scripts applied. The unpatched legacy DB fails 40, which is the negative control;
- generated types match the schema.

## Issues

| # | Issue | Status |
|---|---|---|
| 1 | `purge_test_launch_data()` callable by anon (wipes DB + `auth.users`) | **Fixed**: dropped, UI removed, manual SQL only |
| 2 | `reset_user_password_by_identifier(text,text)`: anyone resets any password | **Fixed**: dropped |
| 3 | 3-arg reset + `record_otp_verification` (caller plants the OTP) + `verify_otp_code` | **Fixed**: dropped, replaced by server-side OTP |
| 4 | Edge functions `send-sms-otp` (caller-chosen OTP) + `update-user-password` → account takeover | **Fixed in repo**. **You** must delete the deployed edge functions |
| 5 | Signup with `role: "admin"` metadata → admin (confirmed by test on old DB) | **Fixed**: role whitelist in `handle_new_user` |
| 6 | `user_roles` self-update to admin | **Fixed** |
| 7 | Client-built fake sessions (`screww_custom_user`), hardcoded admin phones/emails | **Fixed**: identity = Supabase session, admin = `user_roles` |
| 8 | Anyone (anon) could UPDATE every `profiles` / `contractor_profiles` row, manage any portfolio | **Fixed**: owner-only, privileged columns admin-only |
| 9 | Anyone could read/update/delete all notifications; insert as anyone | **Fixed**: own only. Insert via `create_notification()` |
| 10 | Anyone could edit/delete any review, job post, project request, job interest | **Fixed** |
| 11 | Profiles world-readable (every email + phone) | **Fixed**: owner/admin + `public_profiles` view |
| 12 | Aadhaar / ID docs / references public on `contractor_profiles` | **Fixed**: `contractor_kyc` (data migrated, columns dropped) |
| 13 | Homeowner phone, client phone, supplier docs public (guards were client-side only) | **Fixed**: column grants + RPCs |
| 14 | `save_contractor_profile_direct(p_user_id…)` → edit any contractor, confirm any email | **Fixed**: `auth.uid()`, authenticated only |
| 15 | OTP: plaintext, client-chosen, unlimited attempts, no rate limit, CORS `*`, hardcoded keys | **Fixed**: HMAC, server-generated, 5 attempts, per-phone/IP limits, CORS allow-list, fail closed |
| 16 | Phone login via public phone→email lookup; unverified phone could capture someone's sign-up | **Fixed**: server lookup, `verified_phones` |
| 17 | Storage: anon upload/overwrite/delete any file; ID docs in a public bucket | **Fixed in DB/code**. **You** run the KYC file mover |
| 18 | `delete_user_account` referenced non-existent columns (deletion broken for everyone) | **Fixed** |
| 19 | Visitors' likes/comments rewrote the contractor's whole posts JSON | **Fixed**: `feed_post_likes` / `feed_post_comments` |
| 20 | Open redirect via `?redirect=` (react-router advisory bypass) | **Fixed**: `safeRedirectPath` |
| 21 | No security headers / CSP | **Fixed** |
| 22 | Fast2SMS key hardcoded in source | **Removed from code**. **You** rotate the key, then optionally purge history |
| 23 | 47 SQL files, migration chain could not build a DB | **Fixed**: one baseline + deploy scripts + archive |
| 24 | No CI | **Fixed**: `.github/workflows/ci.yml` |
| 25 | TypeScript non-strict, 233 lint errors | **Fixed**: strict on, lint clean |
| 26 | 240 `as any` remain (from 266) | Partially fixed |
| 27 | JobBoard (5.3k lines) / ContractorDashboard (3.4k) | Partially fixed: first pure extractions plus tests. The full split still needs UI tests first |
| 28 | Follows, saved items, availability, accept/decline decisions exist only in localStorage | **Needs your decision**: proposed migration in `05-client-state.md` |
| 29 | react-router v6 ReDoS, zod v3, vitest/tinypool, tar via Capacitor CLI | Needs upgrade work (majors) — see `06-secrets-and-repo.md` |
| 30 | Job contact phone revealed after "interested", not after "accepted" (plan asked for accepted) | Partially fixed: acceptance isn't modelled per job. One-line change in `get_job_contact(s)` to tighten |

## Manual steps (in this order)

1. **Rotate the Fast2SMS API key now.** The old one is public.
2. Production backup.
3. Run deploy step 1 (`supabase/deploy/2026-12-security-hardening/20261202100000_p0_emergency_lockdown.sql`) immediately.
4. Check logs and data for past abuse:
   - Dashboard → Logs → API for `rpc/purge_test_launch_data`, `rpc/reset_user_password_by_identifier`,
     `rpc/record_otp_verification`, `functions/v1/update-user-password`;
   - `SELECT user_id FROM public.user_roles WHERE role = 'admin';`
5. Netlify env vars: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_ANON_KEY`, `AUTH_SECRET`,
   `FAST2SMS_API_KEY`, `VITE_API_BASE_URL` (`02-auth.md`).
6. Maintenance window: deploy steps 2–6, then this branch's frontend, then
   `supabase migration repair --status applied 20261202000000` and `supabase db push` (deploy README).
7. `node scripts/storage/move-kyc-files.mjs` → `--apply` → `--delete-originals`.
8. Supabase dashboard:
   - turn off "Allow new users to sign up";
   - delete edge functions `send-sms-otp`, `update-user-password`, `send-email-otp`.
9. Ship a new Android build (old builds use the removed OTP endpoints).
10. Dump the live schema and diff it against the baseline (`07-database-source-of-truth.md`).
11. Optional: purge history with `git filter-repo` (`06-secrets-and-repo.md`) and move the untracked design files out.
12. Confirm production project = `fulsknlolavjzutgafpr` (`config.toml` says `exxhpzetfluoacelslig`; that is only the local stack name).

## Rollback per phase

| Phase | Code | Database |
|---|---|---|
| 1 | `git revert cefeda9` | Do not restore the dropped functions. Add a narrow policy if a flow breaks |
| 2 | `git revert 26f021c` | none needed (the old OTP RPCs stay gone, so forgot-password stays broken) |
| 3 | `git revert e7bc5dc` | `supabase/manual/rollback/phase3.sql` (re-exposes PII: emergency only) |
| 4 | `git revert 208537b` | `supabase/manual/rollback/phase4.sql` |
| 5 | `git revert 9af6e86` | tables are additive; leave them |
| 6 | `git revert 64a6fc6` (headers: delete the `/*` block in netlify.toml) | — |
| 7 | `git revert 54a2d4a` | none. The baseline only matters for new environments |
| 8 | `git revert b45dccd..3cc0f5d` | `20261203000000` is additive |
