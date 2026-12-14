# Phase 2: sign-in by mobile number

Sign-in is by Indian mobile number only. There is no email sign-in, no Google, and no custom OTP code in the app or the database.
The go-live steps are in `PHONE_AUTH.md`.

## How it works

| Screen | Calls (Supabase Auth, phone provider) |
|---|---|
| Create account: role, name, mobile, password | `signUp({ phone: "+91…", password, options: { data: { full_name, role }, captchaToken, channel: "sms" } })` → 6-digit SMS → `verifyOtp({ phone, token, type: "sms" })` |
| Sign in: mobile + password | `signInWithPassword({ phone, password, options: { captchaToken } })` |
| Forgot password: mobile → SMS code → new password | `signInWithOtp({ phone, options: { shouldCreateUser: false } })` → `verifyOtp(type "sms")` → `updateUser({ password })` |
| Sign-up never finished (`phone_not_confirmed`) | "Send a new code" on the sign-in screen: `resend({ type: "sms", phone })` |

Supabase Auth creates, stores, expires and rate-limits every code. It hands each code to the **Send SMS hook**, the Edge Function `supabase/functions/send-sms`. The hook:

1. checks the Standard Webhooks signature (`SEND_SMS_HOOK_SECRET`). Anything else gets 401;
2. accepts Indian mobile numbers only;
3. caps SMS at 10 per number per day and 300 per day in total (`SMS_PER_NUMBER_DAILY`, `SMS_DAILY_LIMIT`), and fails closed if the limiter is down, which protects the Fast2SMS wallet from SMS pumping;
4. sends through Fast2SMS (`_shared/fast2sms.ts`):
   - the DLT route, with your registered sender and template, when `FAST2SMS_SENDER_ID` and `FAST2SMS_TEMPLATE_ID` are set;
   - otherwise Fast2SMS's own OTP route;
   - it gives up after 4 seconds, because Supabase waits at most 5;
5. never logs the code or the full number.

Errors meant for users go back as HTTP 200 with `{ error: { http_code, message } }`, because Supabase Auth replaces the message of any non-2xx hook reply with "Unexpected status code returned from hook". Examples: "Please use an Indian mobile number (+91).", daily limits, a number on DND. The app shows these messages and hides Supabase's internal ones (`src/services/authApi.ts`, `toAuthError`).

### No account enumeration

- Sign-up with a registered number gets the same answer and the same code screen as a new number, but no SMS is sent and the existing password is unchanged (tested).
- Forgot password for an unknown number: Supabase answers `otp_disabled`. The app treats that as "code sent" and says "If an account exists for this number, a code is on its way".
- Sign-in gives one message for a wrong password and an unknown number.

### Old accounts

`supabase/migrations/20261214000000_phone_auth.sql`:
- gives every older account its SMS-verified number as the Auth phone. The sources are the `<10 digits>@screww.in` address and `verified_phones`. One number per account; if two accounts claim the same number, the older one wins. Passwords are unchanged, so old users sign in with mobile + password. A number that someone only typed into a profile or a job post never becomes a login (tested).
- keeps `profiles.phone` in step with the Auth phone (trigger `on_auth_user_phone_changed`).
- teaches `handle_new_user` to read the phone of new phone sign-ups. The role whitelist still means `admin` can never come from sign-up metadata (tested).
- drops `auth_find_accounts_by_phone`, which was used only by the removed `phone-login` function.

Accounts made by **email only** during the short email period have no phone and cannot sign in after the switch. The data is test data, so the simplest fix is to sign up again. The admin account is handled in `PHONE_AUTH.md`, step 1.

### Removed

Email sign-up and sign-in, email codes and links, Google (web and Android), the "Add your email" dialog, `/auth/callback` and `/auth/confirm` (both now redirect to `/auth`), the Android `in.screww.app://auth/callback` deep link and the `@capacitor/browser` plugin, the email templates, the `phone-login` Edge Function, the `_shared/turnstile.ts` helper, `VITE_SITE_URL`.

Cloudflare Turnstile stays. It is what stops bots from using the sign-up and forgot-password screens to send SMS.

## Cost

Supabase phone auth and the Send SMS hook are free on the Free plan. **Each SMS is paid from your Fast2SMS wallet.** That was your choice for the prototype: Fast2SMS's sign-up credit covers testing; after that, the wallet needs topping up. The caps above limit the worst case to `SMS_DAILY_LIMIT` messages a day.

## How to test

```bash
npx supabase start -x studio,imgproxy,vector,logflare,supavisor,realtime
bash scripts/test-security-local.sh        # includes tests/security/phase2-auth.test.ts
npm test                                   # includes src/test/authApi.test.ts and src/test/fast2sms.test.ts
npm run dev                                # http://localhost:8080/auth
```

Locally, the numbers `90000 00001` … `90000 00009` always get the code `123456`, and no SMS is sent (`[auth.sms.test_otp]` in `config.toml`). Any other number reaches the hook, which has no Fast2SMS key locally and answers "SMS sending is not configured." Never add test numbers to the hosted project. Before the first `npx supabase start`, run `bash scripts/local-hook-secret.sh`: it gives the local function the local hook secret through the git-ignored `supabase/functions/.env`. That secret must never sit in `[edge_runtime.secrets]` in `config.toml`, because `supabase secrets set` pushes that section to the hosted project.

## Roll back

- Frontend: Netlify → Deploys → the last good deploy → "Publish deploy".
- Auth: turn the Email provider back on in the dashboard and disable the Send SMS hook.
- Database: the migration only adds phone numbers to accounts and drops one server-only lookup function. Keeping the numbers is harmless. `phone-login` would need `auth_find_accounts_by_phone` back; it is in `20261210100000_free_auth.sql`.
