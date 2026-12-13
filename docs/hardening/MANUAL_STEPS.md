# Manual steps (things only you can do)

Everything here is free. None of it needs a credit card. Production project: `fulsknlolavjzutgafpr`.
Do the sections in order on deploy day. Each step says what breaks if you skip it.

Commands use these shell variables. Set them in your own terminal and never paste their values into chat, issues or commits:

```bash
export SUPABASE_ACCESS_TOKEN=...   # supabase.com → Account → Access Tokens (free)
export PROJECT_REF=fulsknlolavjzutgafpr
```

---

## 0. Do this today (no frontend change needed)

Anyone with the public anon key can currently **edit or delete every contractor's project history** through the `public_contractor_project_experiences` view (details in `03-rls.md`). This is safe to run right away:

1. Dashboard → SQL Editor → paste `supabase/deploy/2026-12-free-hardening/00_emergency_experiences_view.sql` → Run.
2. The last query must show `false | false`.

---

## A. Sign-in (Phase 2)

### A1. Email sending through Brevo (required)
Supabase's built-in sender only delivers to your own team and a few emails an hour. Without this step, new users never get their code.
1. Create a free account at brevo.com (300 emails/day free).
2. Senders & IP → Domains → add `screww.in`. Add the DKIM, SPF and DMARC records it shows at your DNS host, then wait for "Authenticated".
3. SMTP & API → SMTP → "Generate a new SMTP key". Copy it once.
4. Supabase Dashboard → Project Settings → Authentication → SMTP Settings → Enable custom SMTP:
   - Host `smtp-relay.brevo.com`, port `587`
   - Username: the SMTP login Brevo shows (looks like `xxxx@smtp-brevo.com`)
   - Password: the SMTP key
   - Sender email `no-reply@screww.in`, sender name `SCREWW`
5. Authentication → Rate Limits → "Emails sent per hour": `30`.

### A2. Email templates
Authentication → Emails → Templates. For each template, paste the subject and the file's HTML:

| Template | Subject | File |
|---|---|---|
| Confirm signup | Your SCREWW code: {{ .Token }} | `supabase/templates/confirmation.html` |
| Magic Link | Your SCREWW sign-in code: {{ .Token }} | `supabase/templates/magic_link.html` |
| Reset Password | Reset your SCREWW password: {{ .Token }} | `supabase/templates/recovery.html` |
| Change Email Address | Confirm your new email: {{ .Token }} | `supabase/templates/email_change.html` |
| Password changed (Security notifications, turn on) | Your SCREWW password was changed | `supabase/templates/password_changed_notification.html` |

### A3. URLs
Authentication → URL Configuration:
- Site URL: `https://screww.in`
- Redirect URLs (add each one):
  `https://screww.in/auth/callback`, `https://screww.in/auth/confirm`,
  `https://www.screww.in/auth/callback`, `https://www.screww.in/auth/confirm`,
  `in.screww.app://auth/callback`
  (and `https://screww1.netlify.app/auth/*` if you test on the Netlify URL)

### A4. Email provider settings
Authentication → Sign In / Providers → Email:
- Enable Email provider: **on**
- Confirm email: **on**
- Secure email change: **off**. Old phone accounts have an undeliverable `<phone>@screww.in` address, so only the new address can confirm. The account owner is already signed in when they change it.
- Email OTP expiration: `600` seconds; Email OTP length: `6`
- Minimum password length `8`, password requirements "Letters and digits"
- Authentication → Sign In / Providers → "Allow new users to sign up": **on**. The December deploy turned it off. Sign-up now goes through Supabase Auth, so leaving it off blocks all new accounts.

### A5. Google sign-in
1. console.cloud.google.com → new project "SCREWW" (free; no billing account needed for OAuth).
2. APIs & Services → OAuth consent screen → External. Set the app name, support email, app domain `screww.in`, privacy policy `https://screww.in/privacy` and terms `https://screww.in/terms`. Scopes: `openid`, `email`, `profile` only, so no Google review is needed. Then **Publish app**.
3. Credentials → Create credentials → OAuth client ID → **Web application**:
   - Authorized JavaScript origins: `https://screww.in`, `https://www.screww.in`
   - Authorized redirect URI: `https://fulsknlolavjzutgafpr.supabase.co/auth/v1/callback`
4. Supabase → Authentication → Sign In / Providers → Google → enable, paste the client ID and secret, then save.
   The Android app uses the same web client: the system browser returns to `in.screww.app://auth/callback`.

### A6. Stop sign-up from revealing existing accounts
With SMS auto-confirm on, Supabase answers "User already registered" to a sign-up for an existing email. Keep the phone provider **disabled** and turn auto-confirm off through the Management API:

```bash
curl -sS -X PATCH "https://api.supabase.com/v1/projects/$PROJECT_REF/config/auth" \
  -H "Authorization: Bearer $SUPABASE_ACCESS_TOKEN" -H "Content-Type: application/json" \
  -d '{"sms_autoconfirm": false}'
```
Check it (before A7 step 4 turns on the captcha): sign up on the site with an email that already has an account. You must see the same "check your email" screen as for a new address. In DevTools → Network, the `signup` call must return **200, not 422**.

### A7. Cloudflare Turnstile (captcha)
1. dash.cloudflare.com (free account) → Turnstile → Add widget, mode **Managed**.
   Hostnames: `screww.in`, `www.screww.in`, `screww1.netlify.app`, `localhost` (the Android app runs at `https://localhost`).
2. Netlify → Site configuration → Environment variables: `VITE_TURNSTILE_SITE_KEY` = the **site** key.
3. Edge Function secret (used by `phone-login`):
   ```bash
   npx supabase secrets set --project-ref $PROJECT_REF TURNSTILE_SECRET_KEY=<secret key>
   ```
   Never set `ALLOW_NO_CAPTCHA` in production.
4. **After** the new frontend is live (step A10): Authentication → Attack Protection → Enable Captcha protection → Cloudflare Turnstile → paste the **secret** key. Doing this earlier breaks sign-in for the old frontend.

### A8. Netlify environment
Full guide, including domains and what to check after deploying: `NETLIFY.md`.
Keep `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` (the build now stops without them, or if the key is a secret key).
Add: `VITE_SITE_URL=https://screww.in`, `VITE_TURNSTILE_SITE_KEY` (A7).
Delete (no longer used, and some of them are secrets): `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `AUTH_SECRET`, `FAST2SMS_API_KEY`, `OTP_MAX_PER_IP_PER_HOUR`, `VITE_API_BASE_URL`, `ALLOWED_ORIGINS`.

### A9. Edge Functions
```bash
npx supabase link --project-ref $PROJECT_REF
npx supabase functions deploy phone-login --no-verify-jwt
npx supabase functions deploy health --no-verify-jwt
npx supabase functions list            # then delete the old ones if they are still listed:
npx supabase functions delete send-sms-otp
npx supabase functions delete update-user-password
npx supabase functions delete send-email-otp
```

### A10. Database and frontend (same maintenance window)
The migration drops the SMS/OTP functions that the old Netlify functions call, so old builds lose SMS login the moment it runs. Production has **not** had the December deploy yet (its migration history is empty). First do section 1 of `supabase/deploy/2026-12-free-hardening/README.md`: the emergency file, the six December files, `01_bridge_to_baseline.sql`, then `migration repair` of `20261202000000` only.
```bash
npx supabase db push --dry-run         # review the list: only migrations newer than 20261202000000
npx supabase db push
```
Then deploy the frontend from this branch (Netlify builds on push, or "Trigger deploy"). Then do A7 step 4.

### A11. Fast2SMS (required: the key is public)
The Fast2SMS API key is **hard-coded in git history** (commit `3d4603a`, `netlify/functions/send-sms-otp.ts`) and was in the Netlify env.
Fast2SMS dashboard → API → regenerate the key and don't store the new one anywhere (that kills the old key). Then close the account or stop topping it up.
Also delete the `FAST2SMS_API_KEY=` line from your local `.env` (it was never committed).

### A11b. Storage clean-up (Phase 4)
After A10, run the two storage scripts as described in `04-storage.md`, under "Manual steps": dry run first, then `--apply`.

### A11c. Backups and keep-alive (Phase 5)
Add the four GitHub Actions secrets and test one backup, as in `05-database.md`, under "Manual steps".

### A12. Android users on old app versions
Old APKs call `/api/auth-*`, which no longer exists. Ship the new app build (section C) at the same time. The minimum-version prompt (Phase 8) makes later forced updates possible: once the new build is live on Play, set `min_supported_app_version` (B3) so old builds show "Update required" instead of a broken sign-in.

---

## B. Database and app platform (Phases 6 and 8)

B1–B4 run after A10 (`db push` applies migrations `20261210500000_user_state` and `20261210600000_app_platform` too).

### B1. Push notifications (optional, free; skip to keep push off)
1. console.firebase.google.com → Add project (Spark plan, free; no billing account) → Add app → Android, package `in.screww.app`.
   Download `google-services.json` to `android/app/google-services.json`. It identifies the app; it is not a secret.
2. Project settings → Service accounts → **Generate new private key** (a JSON file). Store it as an Edge Function secret, then delete the file:
   ```bash
   npx supabase secrets set --project-ref $PROJECT_REF FCM_SERVICE_ACCOUNT_JSON="$(cat path/to/key.json)"
   ```
3. Make a webhook secret and store it in two places (Edge Function secret, and Vault for the database trigger):
   ```bash
   PUSH_SECRET=$(openssl rand -hex 32)
   npx supabase secrets set --project-ref $PROJECT_REF PUSH_WEBHOOK_SECRET="$PUSH_SECRET"
   echo "$PUSH_SECRET"   # paste into the SQL below, then clear your terminal
   ```
   Dashboard → SQL Editor:
   ```sql
   select vault.create_secret('<PUSH_SECRET>', 'push_webhook_secret');
   select vault.create_secret('https://fulsknlolavjzutgafpr.supabase.co/functions/v1/send-push', 'push_function_url');
   ```
4. `npx supabase functions deploy send-push --no-verify-jwt --project-ref $PROJECT_REF`
5. Build the Android app with `VITE_PUSH_ENABLED=true` (for example in `.env.production.local`, or in the shell before `npm run build`).
6. Test: sign in on the phone, allow notifications, then from another account show interest in one of your jobs.
   Dashboard → Edge Functions → send-push → Logs should show a 200.

### B2. Check that deletion and export work (2 minutes)
Make a throw-away account on the live site, follow a contractor, save a post, then `/delete-account` → "Download a copy of my data" (a JSON file downloads), then delete the account. Sign-in with it must fail afterwards.

### B3. App versions (each Android release)
```sql
update public.app_config set value = to_jsonb('1.0.4'::text) where key = 'latest_app_version';
-- only when old builds must stop working:
update public.app_config set value = to_jsonb('1.0.4'::text) where key = 'min_supported_app_version';
```

### B4. Check the client-IP header once (a day after deploy)
Anonymous rate limits (profile views, error reports) key on `public.request_ip()`, which prefers Cloudflare's
`cf-connecting-ip`. Check that real addresses arrive. Dashboard → SQL Editor:
```sql
select split_part(bucket, ':', 2) as ip, count(*)
from public.auth_rate_events
where bucket like 'view:%' and created_at > now() - interval '1 day'
group by 1 order by 2 desc limit 10;
```
Good: many different addresses. Bad: `unknown`, or one address for nearly everything (then all signed-out visitors
share one limit and view counts stop growing). If bad, the header order in `request_ip()` needs changing.

---

## C. Android release (Phase 7)

### C1. Change the keystore password (required: the old one is public)
Follow `07-android.md` → "Rotate the keystore password". Keep the keystore and `key.properties` outside the repository and back them up (a password manager or an encrypted drive). Losing the upload key without Play App Signing means you can never update the app.

### C2. App Links fingerprint
Play Console → your app → Test and release → Setup → **App signing** → copy "SHA-256 certificate fingerprint" of the **app signing key**.
Put it in `public/.well-known/assetlinks.json` instead of `REPLACE_WITH_PLAY_APP_SIGNING_SHA256_FROM_PLAY_CONSOLE` (format `AB:CD:…`) and deploy the site.
If you also install debug or locally signed builds, add their fingerprints too (`keytool -list -v -keystore <file>`).
Check: `https://screww.in/.well-known/assetlinks.json` loads, then Google's tester:
`https://digitalassetlinks.googleapis.com/v1/statements:list?source.web.site=https://screww.in&relation=delegate_permission/common.handle_all_urls`

### C3. Build and publish
`07-android.md` → "Release checklist". Test the release build on a real phone before promoting it from internal testing.

### C4. UptimeRobot and Dependabot
`09-ci-ops.md` → Monitoring. Dependabot starts by itself once `.github/dependabot.yml` is on the default branch.

### C5. Unused 21 MB video
`public/screww/7.mp4` is not used by the app but ships in every APK and deploy. Delete it if nothing outside the app links to it (`09-ci-ops.md`).
