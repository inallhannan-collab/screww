> **Superseded (December 2026, free-tier hardening).** SMS OTP, Fast2SMS and the Netlify `auth-*` functions
> described below were removed. Sign-in now uses Supabase Auth (email codes, Google) plus one Edge Function for
> legacy phone + password accounts. Current design: [`docs/hardening/02-auth.md`](../hardening/02-auth.md).
> This page is kept for history only.

# Phase 2 — Server-side auth

## Flows

| Flow | Browser | Server (Netlify, service role) |
|---|---|---|
| Sign-up / OTP login | `requestOtp` → `verifyOtpForLogin` → (new) `completeSignup` | `auth-send-otp`, `auth-verify-otp`, `auth-complete-signup` |
| Phone + password login | `signInWithPassword(<phone>@screww.in)`; on failure `auth-phone-login` | `auth-phone-login` (accounts whose email changed / additional phones) |
| Forgot password | `requestOtp` → `verifyOtpForReset` → `resetPassword` | `auth-verify-otp` (intent reset) → `auth-reset-password` (`auth.admin.updateUserById`) |
| Verify a phone while signed in | `otpService.verifyOtp(phone, otp, purpose)` | `auth-verify-phone` (Bearer token) |

Every success ends in a real Supabase session. The server hands the browser a one-time
`token_hash` (from `auth.admin.generateLink`), and the browser exchanges it with
`supabase.auth.verifyOtp({ token_hash, type: "magiclink" })`. The session is therefore minted from
the user's own IP, so Supabase rate limits apply per user, not to the Netlify IP.

OTPs: `crypto.randomInt`, stored as HMAC-SHA256(`AUTH_SECRET`), 10 min TTL, 5 attempts, single use.
Limits: 3 sends / phone / 15 min; `OTP_MAX_PER_IP_PER_HOUR` (default 10) / IP; 30 verifies / IP / 15 min;
10 password logins / phone / 15 min.

The step 1 screen now **always sends an OTP**. It used to check whether the number was registered and
skip to the password screen, which revealed whether any number had an account. Returning users are
signed in straight from the OTP, and the password login remains available.

## Netlify environment variables (Site settings → Environment variables)

| Name | Required | Value |
|---|---|---|
| `SUPABASE_URL` | yes | `https://fulsknlolavjzutgafpr.supabase.co` |
| `SUPABASE_SERVICE_ROLE_KEY` | yes | Dashboard → Settings → API → service_role (**secret**, Functions scope only) |
| `SUPABASE_ANON_KEY` | yes | publishable/anon key (or keep `VITE_SUPABASE_PUBLISHABLE_KEY`) |
| `AUTH_SECRET` | yes | ≥ 32 random chars: `openssl rand -base64 48` (**secret**) |
| `FAST2SMS_API_KEY` | yes | the **new, rotated** key (**secret**) |
| `VITE_API_BASE_URL` | for the Android build | `https://screww.in` |
| `OTP_MAX_PER_IP_PER_HOUR` | no | default 10 |
| `ALLOWED_ORIGINS` | no | extra comma-separated origins (defaults: screww.in, www, screww1.netlify.app, Capacitor, localhost) |
| `FAST2SMS_SENDER_ID` / `_TEMPLATE_ID` / `_ENTITY_ID` / `_CHAIN_ID` | no | DLT ids (defaults are the current ones) |

The functions refuse to work (HTTP 503) if a required secret is missing. Nothing falls back to a hardcoded value.

## Manual steps

1. **Rotate the Fast2SMS API key now.** The old key was hardcoded in the repo, so treat it as public.
2. Set the env vars above, then redeploy.
3. Supabase Dashboard → Authentication → Providers → Email: **disable "Allow new users to sign up"**.
   Sign-ups now go through `auth-complete-signup` (the admin API still works), so this blocks direct
   `auth.signUp()` calls with forged metadata or unverified phone numbers.
4. Delete the old edge functions from the project:
   `npx supabase functions delete send-sms-otp update-user-password send-email-otp --project-ref fulsknlolavjzutgafpr`
5. Check for abuse that already happened (SQL editor):
   ```sql
   SELECT user_id, created_at FROM public.user_roles WHERE role = 'admin';  -- every row must be someone you know
   ```
   Also check Dashboard → Logs → API for `rpc/purge_test_launch_data`, `rpc/reset_user_password_by_identifier`,
   `rpc/record_otp_verification` and `functions/v1/update-user-password`.
6. Ship a new Android build. Old app versions call `/api/send-sms-otp` and `verify_otp_code`, which no longer exist.
