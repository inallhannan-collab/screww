# Phase 9: CI, dependency updates, monitoring, secrets

## CI (`.github/workflows/ci.yml`, free GitHub Actions minutes)

| Job | What it checks |
|---|---|
| checks | lint, typecheck, unit tests, production build, no secret-looking strings in `dist/` |
| secrets | gitleaks v8.30.1 over the checked-out files (values redacted in the log) |
| android | web build, `cap sync`, `assembleDebug`, and that `assembleRelease` refuses to run without signing details |
| edge-functions | `deno check` on every Edge Function |
| security | starts local Supabase from `supabase/migrations`, runs the RLS / auth / storage attack tests, and checks that `types.ts` matches the schema |

Private repositories get 2000 free minutes a month; one full run uses about 15–20. Public repositories are unlimited.

## Dependabot (`.github/dependabot.yml`)

npm weekly (minor and patch grouped into one PR), Gradle and GitHub Actions monthly. Merge when CI is green;
test major versions (React, Vite, Capacitor, supabase-js) on their own.

## Monitoring (free)

- **Uptime:** UptimeRobot free plan (50 monitors, 5-minute checks, email alerts). Add two HTTP(s) monitors:
  `https://screww.in/` and `https://fulsknlolavjzutgafpr.supabase.co/functions/v1/health` (expects 200 and
  `"ok":true`). The health function runs one cheap database query.
- **Keep-alive:** the free Supabase project pauses after 7 days without traffic; `maintenance.yml` pings the
  health function daily. GitHub disables scheduled workflows in repositories with no commits for 60 days. If that
  happens, GitHub emails you; re-enable the workflow under Actions.
- **Errors:** `client_error_reports` (08-app-platform.md).
- **Backups:** `maintenance.yml` daily encrypted dump, kept 14 days (05-database.md).

## Secrets scan results (this run)

Scanned with gitleaks (redacted output; no values were printed).

| Where | What | Action |
|---|---|---|
| git history, commit `3d4603a`, `netlify/functions/send-sms-otp.ts` | **A Fast2SMS API key hard-coded as a fallback** | Revoke it in the Fast2SMS dashboard (MANUAL_STEPS A11). The file is deleted in the working tree. |
| git history, commit `3d4603a`, `android/app/build.gradle` | The release keystore password | Change the password (07-android.md). |
| git history, commit `26f021c`, `tests/security/phase2-auth.test.ts` | Passwords of throw-away local test accounts | False positive, no action. |
| local `.env` (git-ignored, never committed) | `FAST2SMS_API_KEY=` still present | Delete the line after revoking the key. |
| local `supabase/.temp/` (git-ignored) | Local Supabase demo keys | Normal for local development, no action. |
| tracked files today | nothing | — |

Removing these from history is optional once the keys are revoked; the `git filter-repo` commands are in
07-android.md (add a line `<the Fast2SMS key>==>REMOVED` to `replacements.txt`). Do not run them without
coordinating: they rewrite history and need a force-push.

## Large files

| File | Size | Notes |
|---|---|---|
| `public/screww/7.mp4` | 20.9 MB | **Not referenced anywhere in `src/` or `index.html`.** It is copied into every web deploy and every APK (about half of the 39 MB debug APK). Remove it with `git rm public/screww/7.mp4` if nothing outside the app links to it. If it is needed, upload it to Supabase Storage and link to it there. |
| `public/screww/*.png` (≈15 files) | 0.1–0.2 MB each | Could be converted to WebP (about 70% smaller) with a free tool such as `squoosh-cli`. |
| `android/app/src/main/res/drawable*/splash.png` | 0.1 MB each | Normal. |

Removing the file from the working tree does not shrink the git repository; history keeps it unless rewritten.
