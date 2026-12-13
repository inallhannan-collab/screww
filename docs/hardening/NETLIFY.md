# Deploying the website on Netlify

Everything Netlify needs to build the site is in the repository. What is left is clicks in the Netlify UI.
The free plan is enough.

## Already in the repository

| File | What it does |
|---|---|
| `netlify.toml` | Build command `npm run build`, publish folder `dist`, Node 22 (same as CI), SPA fallback (`/*` → `/index.html`, so direct links such as `/feed?post=…` work), security headers and CSP, long caching for `/assets/*`, no caching for `index.html`, JSON content type for `/.well-known/assetlinks.json` |
| `vite.config.ts` | Stops a production build when `VITE_SUPABASE_URL` or `VITE_SUPABASE_PUBLISHABLE_KEY` is missing or malformed, when the key is a **secret** key, or when any `VITE_` variable looks like a secret. Without this a bad setting deploys a blank page or leaks a key. It prints variable names, never values. |

`public/_redirects` was removed: it still forwarded `/api/send-sms-otp` to a Netlify function that no longer exists,
and it duplicated the SPA rule in `netlify.toml`. There are no Netlify Functions any more; sign-in runs on Supabase.

## One-time setup in the Netlify UI

1. **Site and branch.** Site configuration → Build & deploy → Continuous deployment: the repository is linked and
   the production branch is the one you merge the hardening work into (usually `main`). Leave "Base directory",
   "Build command" and "Publish directory" **empty**: `netlify.toml` sets them, and the UI values would override it.
2. **Environment variables.** Site configuration → Environment variables. Scope: Builds. Same value in every
   deploy context.

   | Variable | Value | |
   |---|---|---|
   | `VITE_SUPABASE_URL` | `https://fulsknlolavjzutgafpr.supabase.co` | required |
   | `VITE_SUPABASE_PUBLISHABLE_KEY` | Supabase Dashboard → Project Settings → API Keys → the **publishable** key (`sb_publishable_…`) or the legacy **anon** key | required |
   | `VITE_SITE_URL` | — | no longer used (it was for email links and Google sign-in); you can delete it |
   | `VITE_TURNSTILE_SITE_KEY` | Cloudflare Turnstile **site** key (MANUAL_STEPS A7) | required before captcha is turned on in Supabase |

   - Do **not** tick "Contains secret values" for these. They are public by design and end up in the browser
     bundle; marked as secret, Netlify's secret scan would fail the build.
   - Never add a `VITE_` variable holding a service-role key, `sb_secret_…` key, Turnstile secret or any other
     secret. The build refuses them.
   - Delete the old variables (MANUAL_STEPS A8): `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`,
     `AUTH_SECRET`, `FAST2SMS_API_KEY`, `OTP_MAX_PER_IP_PER_HOUR`, `VITE_API_BASE_URL`, `ALLOWED_ORIGINS`.
3. **Domains.** Domain management: `screww.in` as the primary domain and `www.screww.in` as an alias (Netlify
   redirects one to the other). HTTPS: "Verify DNS configuration", then let Netlify issue the free Let's Encrypt
   certificate. The site sends `Strict-Transport-Security` with `includeSubDomains`, so every subdomain of
   `screww.in` must serve HTTPS.
4. **Deploy previews (optional).** Previews use the production database, so treat them as production. Email and
   Google sign-in return to the address the user came from; to sign in on a preview, add
   `https://**--screww1.netlify.app/**` to Supabase → Authentication → URL Configuration → Redirect URLs.

## If the build fails

| Message in the deploy log | Fix |
|---|---|
| `Build stopped: the build environment is not ready.` | Read the listed variable names and fix them in step 2. |
| `Secrets scanning found secrets in build` naming one of the `VITE_` variables above | Make sure the variable is not marked as secret. If Netlify's smart detection still flags it, add the environment variable `SECRETS_SCAN_OMIT_KEYS` = `VITE_SUPABASE_PUBLISHABLE_KEY,VITE_SUPABASE_URL,VITE_TURNSTILE_SITE_KEY,VITE_SITE_URL`. Only ever do this for those public values. |
| `npm ci` errors about the lockfile | Run `npm install` locally, commit `package-lock.json`, push again. |

## Deploy order

On the production deploy day, the frontend goes live **right after** `npx supabase db push` (MANUAL_STEPS A10):
the migrations remove the old SMS sign-in that the current live site uses. Then turn on captcha (A7 step 4).

## Check after each production deploy (5 minutes)

1. `https://screww.in/feed` opened directly (not by clicking) loads the feed, not a 404.
2. `https://screww.in/.well-known/assetlinks.json` shows JSON.
3. Open DevTools → Console on the home page, the feed, a contractor profile and the sign-in screen: there must be
   no "Content-Security-Policy" errors. If one appears, the blocked address must be added to the matching
   directive in `netlify.toml`, never with a wildcard such as `https:`.
4. Sign in with an email code and with Google; upload one photo.
5. `curl -sI https://screww.in/ | grep -iE "content-security-policy|strict-transport-security"` shows both headers.

## Roll back

Netlify → Deploys → pick the previous deploy → "Publish deploy". This only changes the website. After the
December migrations are in production, an older frontend cannot sign anyone in (its SMS functions are gone),
so roll back to a deploy made **after** the migrations, or fix forward.
