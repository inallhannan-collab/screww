# Switching production to mobile number sign-in

How it works: `02-auth.md`. Production project: `fulsknlolavjzutgafpr`.
Do the steps in order. Steps 1–5 are safe while the current site is live. Merging the `phone-auth` branch into `main` (step 6) deploys the new sign-in screens.

```bash
export PROJECT_REF=fulsknlolavjzutgafpr
npx supabase link --project-ref $PROJECT_REF
```

## 1. Make sure you can still sign in as admin

After the switch, an account can sign in only if it has a mobile number in Supabase Auth.
- Accounts that signed up by SMS in the past get their number automatically in step 5.
- An account that signed up **by email** does not. If your admin account is one of those, give it your number first.

Dashboard → SQL Editor:

```sql
-- your 10-digit mobile number with 91 in front, and your admin email
update auth.users
   set phone = '91XXXXXXXXXX', phone_confirmed_at = now()
 where email = 'your-admin-email@example.com';
```

If it fails with "duplicate key", another account already has that number. Delete the other (test) account in Authentication → Users and run it again.

## 2. Fast2SMS

1. **Regenerate the API key.** The old key is in the public GitHub history. Fast2SMS → Dev API → regenerate. The new key is used only in step 3, so don't save it anywhere else.
2. **DLT (what Screww used before):**
   - Fast2SMS → DLT SMS: check that sender `SCREWW` and the OTP template (Message ID `224973` in the old code) are still approved.
   - The template must have one `{#var#}` for the code.
   - Without DLT, leave the `FAST2SMS_SENDER_ID` / `FAST2SMS_TEMPLATE_ID` secrets out. The hook then uses Fast2SMS's own OTP route, which may first ask you to verify your website in the Fast2SMS dashboard.
3. Check the wallet balance. Every SMS is charged; your sign-up credit covers testing.

## 3. Edge Function and its secrets

Dashboard → Edge Functions → Secrets (typing them there keeps the key out of your shell history). Add:

| Name | Value |
|---|---|
| `FAST2SMS_API_KEY` | the new key from step 2 |
| `FAST2SMS_SENDER_ID` | `SCREWW` |
| `FAST2SMS_TEMPLATE_ID` | `224973` (your DLT template's Message ID) |
| `FAST2SMS_ENTITY_ID` | `1201178765105504241` (as in the old code; leave out if Fast2SMS does not need it) |
| `FAST2SMS_CHAIN_ID` | `1215178938077434020` (same) |
| `SMS_DAILY_LIMIT` | optional, default `300` SMS a day in total |
| `SMS_PER_NUMBER_DAILY` | optional, default `10` a day per number |

The DLT values are public registration ids, not secrets. Then deploy the function:

```bash
git checkout phone-auth        # or run this from a checkout of that branch
npx supabase functions deploy send-sms --no-verify-jwt --project-ref $PROJECT_REF
```

## 4. Auth settings (Dashboard → Authentication)

1. **Auth Hooks → Add hook → Send SMS hook:**
   - Type HTTPS, URL `https://fulsknlolavjzutgafpr.supabase.co/functions/v1/send-sms`.
   - Click **Generate secret** and copy it (`v1,whsec_…`).
   - Add it in Edge Functions → Secrets as `SEND_SMS_HOOK_SECRET`.
   - Then save the hook.
2. **Sign In / Providers → Phone → Enable:**
   - "Enable phone confirmations": **on**.
   - SMS OTP expiry: `600` seconds. The screen says "expires in 10 minutes", and Supabase's default is much shorter.
   - OTP length: `6`.
   - If the form insists on an SMS provider, pick Twilio and type `unused` in its fields. While the Send SMS hook is on, Supabase sends every SMS through the hook and never calls Twilio. The local stack is set up the same way.
3. **Sign In / Providers → "Allow new users to sign up": on.**
4. **Rate Limits → "SMS messages sent per hour":** `30` (project-wide; raise it later if real users hit it).
5. Leave **Email** and **Google** on for now. The current live site still uses them until step 6.

Quick check before merging: on https://screww.in nothing changes yet. In Authentication → Users nothing new appears either.

## 5. Database

```bash
npx supabase db push --dry-run   # must list only 20261214000000_phone_auth.sql
npx supabase db push
```

This gives old SMS accounts their number for sign-in and removes the lookup that `phone-login` used, so the old site's "mobile + password" stops working from here. Go straight on to step 6.

## 6. Deploy the new site

Merge `phone-auth` into `main` (GitHub → Pull requests → New → base `main`, compare `phone-auth` → Merge). Netlify deploys `main` automatically. Wait for "Published".

Then test on https://screww.in with your own phone:
1. Create account → your number → SMS arrives → enter the code → you land on the right page.
2. Sign out → sign in with mobile + password.
3. Wrong password → "Incorrect mobile number or password."
4. Forgot password → code by SMS → new password → sign in with it.
5. Create account again with the same number → the code screen appears, but no SMS comes. That is intended: the screen never reveals who is registered.
6. Your admin account (step 1) signs in with mobile + password and opens /admin.

If no SMS arrives: Edge Functions → `send-sms` → Logs. Lines start with `[send-sms]`, and the Fast2SMS reason is in the log (never the code). Each sent SMS logs `sent in … ms`; a slow Fast2SMS logs `still sending … finishing in the background` (the code stays valid and the SMS arrives a little later).

Error messages end with a short reference, so a screenshot tells which step failed:

| Reference | Meaning | What to do |
|---|---|---|
| `sms-hourly` | Supabase's project-wide "SMS messages sent per hour" cap (section 4, step 4). Every create-account, resend and forgot-password request counts, even ones that send nothing. | Authentication → Rate Limits: raise it (for example to 100). The hook still caps the day at `SMS_DAILY_LIMIT` (300) and 10 per number. |
| `sms-daily` | The hook's own daily cap (`SMS_DAILY_LIMIT`, default 300) | Wait for tomorrow, or raise the secret if the Fast2SMS wallet allows. |
| `sms-limiter` | The hook could not reach the database | Edge Functions → `send-sms` → Logs (`rate limiter failed`). |
| `f2s-412`, `f2s-413`, `f2s-430`, `f2s-431` | Fast2SMS does not accept the API key (wrong, regenerated, disabled or expired) | Fast2SMS → Dev API: copy the **current** key into Edge Functions → Secrets → `FAST2SMS_API_KEY`, then try again. The key in your local `.env` is not the one production uses. |
| `f2s-432`, `f2s-414` | The key is limited to certain IP addresses, or the IP is blacklisted. Supabase Edge Functions have no fixed IP, so an IP limit always fails. | Fast2SMS → Dev API → the key's permissions: remove the IP restriction. |
| `f2s-416`, `f2s-999` | Wallet empty, or the first ₹100 recharge was never made (Fast2SMS refuses all API sends until then) | Recharge the Fast2SMS wallet by ₹100 or more. |
| `f2s-996`, `f2s-998` | OTP route (used when the DLT secrets are not set) needs website verification, or is blocked for the account | Set the DLT secrets (step 3), or finish "OTP Message" website verification in Fast2SMS. |
| `f2s-406`, `f2s-424`, `f2s-425`, `f2s-434`, `f2s-500` | DLT sender id or template is invalid, blocked, not added in the panel, or the code does not fit the template's variable | Fast2SMS → DLT SMS: sender `SCREWW` and Message ID `224973` approved, with exactly one `{#var#}`. Check `FAST2SMS_SENDER_ID` / `FAST2SMS_TEMPLATE_ID`. |
| `f2s-415` | Fast2SMS account disabled or blocked | Contact Fast2SMS support. |
| `f2s-<other number>` | Fast2SMS refused the message | Its text is in Edge Functions → `send-sms` → Logs; full list: https://docs.fast2sms.com/reference/error-code-list |
| (no reference) "Too many codes were sent to this number a moment ago" | Fast2SMS status 995: its spam guard refuses repeated messages to one number. Repeated tests with your own number cause it. | Wait a few minutes. |
| `f2s-timeout`, `f2s-network` | Fast2SMS did not answer | Usually passes; try again. |
| `hook_timeout`, `unexpected_failure`, other codes | Supabase Auth's own error | Authentication → Logs, filtered on the time of the screenshot. |
| `sms-config` | A secret is missing | Edge Functions → Secrets: `SEND_SMS_HOOK_SECRET`, `FAST2SMS_API_KEY`. |

"Please wait 42 seconds before asking for another code" is Supabase's one-code-per-minute rule for each number, not an error.

### The screen says "code sent", but no SMS comes

These are not failures of the screen; check them in this order:
1. **The number already has an account** (sign-up) or **has no account** (forgot password). Supabase answers the same way and sends nothing, so the screen never reveals who is registered. Try "Sign in", or create the account with another number.
2. **The hook answered before Fast2SMS finished.** The hook replies within 2.5 s (Supabase gives up at 5 s). If Fast2SMS is still busy then, a later refusal (wrong key, empty wallet, DND, spam guard) is only in Edge Functions → `send-sms` → Logs: look for `Fast2SMS did not accept the message … after N ms`. It is the usual reason for "no error, no SMS" right after the function has been idle.
3. **The number is on DND** and the DLT template is a promotional one. Fast2SMS may accept the message and the operator drops it. Use a transactional/service-implicit OTP template.
4. **An old Android build.** Builds up to `1.0.3` (versionCode 4, 17 Nov) call `https://screww.in/.netlify/functions/send-sms-otp`, which no longer exists (404), so they never send a code. They also predate the "Update required" screen (added 12 Dec), so `min_supported_app_version` cannot reach them: only an update from Google Play fixes them. Builds from `1.1.1` (15 Dec) on have the new sign-in. Find the installed version in Android → Settings → Apps → Screww. `latest_app_version` and `min_supported_app_version` in `app_config` were both still `1.0.0` on 2026-12-23, so even builds that have the screen are never told to update (MANUAL_STEPS B3).
5. **Supabase's own limits.** One code per number per 60 s, and "SMS messages sent per hour" (`sms-hourly`).

Signing out ends the sign-in on that device only. Changing the password (including "Forgot password") signs the account out on its other devices, on purpose.

If every attempt says "We could not send the SMS right now", Supabase Auth and the function disagree on the hook secret. Copy the secret from Authentication → Hooks → Send SMS hook into Edge Functions → Secrets → `SEND_SMS_HOOK_SECRET` (or generate a new one there, save the hook, and paste it into the function secret). Never add an `[edge_runtime.secrets]` section to `supabase/config.toml`: `supabase secrets set` pushes it to production along with whatever you set.

## 7. Switch the old methods off (after step 6 works)

1. Authentication → Sign In / Providers: **Email → disable**, **Google → disable**.
2. Authentication → URL Configuration: you can remove the `/auth/callback`, `/auth/confirm` and `in.screww.app://auth/callback` redirect URLs.
3. If you had set up Brevo SMTP for email codes, you can turn custom SMTP off.
4. Remove the old function and its secret:
   ```bash
   npx supabase functions delete phone-login --project-ref $PROJECT_REF
   npx supabase secrets unset TURNSTILE_SECRET_KEY --project-ref $PROJECT_REF
   ```
   Turnstile itself stays on in Authentication → Attack Protection. It now protects the SMS screens.
5. Netlify → Environment variables: `VITE_SITE_URL` is no longer used and can be deleted.

## 8. Android app

The installed app still shows the old email / Google screens, which stop working in step 7. Build and ship a new version from `main` (MANUAL_STEPS section C). Once it is on Play, raise `min_supported_app_version` (MANUAL_STEPS B3) so old versions show "Update required".
