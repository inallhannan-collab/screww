# Phase 2: free sign-in (no SMS)

## What changed

| Before | After |
|---|---|
| Sign-up and login by SMS code (Fast2SMS, paid) through Netlify functions | Supabase Auth only (free tier): email + password, 6-digit email codes, Google |
| Custom OTP table, HMAC'd codes, own rate limiter in Netlify | GoTrue's own codes, expiry and rate limits; Cloudflare Turnstile (free) on every call that sends email or checks a password |
| `/api/auth-*` Netlify functions holding the service-role key | No Netlify functions. One Supabase Edge Function, `phone-login`, which keeps phone + password sign-in for numbers that were SMS-verified in the past |
| Session in `localStorage` on Android | Android Keystore-backed storage (`capacitor-secure-storage-plugin`); the web keeps `localStorage` |
| Phone shown as "verified" on job posts and contractor profiles | Phone is format-checked only. It is never a login unless it was SMS-verified before this change |

### Sign-in paths

- **Email + password.** Sign-up sends a 6-digit code (and a link to `/auth/confirm`). The account works after either.
- **Email code** ("Email me a code"). Never creates an account. Unknown addresses get the same answer as known ones.
- **Google.** Web: redirect to `/auth/callback` with PKCE. Android: the system browser (Google blocks WebView sign-in) returns to `in.screww.app://auth/callback`, then `exchangeCodeForSession`.
- **Mobile number + password.** Only numbers that were SMS-verified on old accounts: the synthetic `<10 digits>@screww.in` address, or a row in `verified_phones`. A number typed into a profile or a job post never becomes a login (tested).
- **Forgot password.** A code by email. Legacy accounts with no real email are asked, after sign-in, to add one (`AddEmailGate`). A legacy user who **forgot** their password and never added an email has no free self-service path, so the screen tells them to write to support. This is the one trade-off of dropping SMS.

### Server pieces

- `supabase/migrations/20261210100000_free_auth.sql`
  - drops the OTP tables and functions and the legacy `reset_user_password_by_identifier`, `verify_otp_code`, `record_otp_verification` and `purge_test_launch_data`;
  - backfills `verified_phones` from synthetic emails;
  - restricts `auth_find_accounts_by_phone` and `auth_rate_limit_hit` to `service_role`;
  - keeps `profiles.email` in step with `auth.users.email`;
  - hardens `handle_new_user` (role whitelist so `admin` can never come from sign-up, https-only avatar, length limits).
- `supabase/functions/phone-login`: Turnstile check, then a limit of 30 attempts per IP and 10 per number per 15 minutes (in Postgres), then a password sign-in. It returns only the two tokens. Every failure gets the same 401 text.
- `supabase/functions/health`: used by the uptime monitor in Phase 9.
- `supabase/templates/*.html`: emails show the code and a button. Configured in `config.toml` for local; copy them into the dashboard for production (see `MANUAL_STEPS.md`).

### Something the plan did not mention (found by the tests)

With **SMS auto-confirm** on (the default when phone confirmations are off), GoTrue answers `422 User already registered` to an email sign-up for an existing address, which reveals who has an account. `config.toml` now sets `[auth.sms] enable_confirmations = true`. Production needs the same setting (see `MANUAL_STEPS.md`, step A6).

## Free-tier limits to know

- Supabase's built-in email sender allows only a few emails an hour and only to team members. **Custom SMTP is required**: Brevo's free plan sends 300 emails a day.
- Leaked-password protection (HaveIBeenPwned) is a Pro feature. The app requires 8+ characters with letters and digits instead.
- GoTrue's per-IP sign-in limit also counts the Edge Function's own calls, so heavy phone-login use from many users shares one bucket. At current traffic this does not matter. If it ever does, raise "Sign-ins and sign-ups" in Auth → Rate Limits.

## How to test

```bash
npx supabase start
bash scripts/test-security-local.sh                      # 88 tests, includes tests/security/phase2-auth.test.ts
npm test                                                 # unit tests incl. src/test/authApi.test.ts
npm run dev                                              # sign up at http://localhost:8080/auth; read the code at http://127.0.0.1:55324 (Mailpit)
```

By hand on a deployed preview:
1. Sign up with a new email, enter the code, and land on the dashboard.
2. Sign out, then use "Email me a code" and sign in.
3. Forgot password: get the code, set a new password, then sign in with it.
4. Sign in with Google (web, then the Android app).
5. Sign in with an old phone account plus its password, and confirm the "Add your email" dialog appears.
6. Sign up again with the same email. The screen must look the same as for a new address.

## Roll back

- Frontend: redeploy the previous Netlify build (Deploys → pick the last good one → "Publish deploy").
- Database: the migration only drops OTP objects, which the old Netlify functions need. To go back, re-run `supabase/deploy/2026-12-security-hardening/20261202200000_phase2_server_side_auth.sql` and restore the old Netlify functions from git (`git checkout main -- netlify netlify.toml`). The new functions, triggers and the `verified_phones` backfill are harmless to keep.
