# SCREWW free-tier hardening: final report (December 2026)

> **Update, 14 December 2026: sign-in is by mobile number again.** You chose SMS through Fast2SMS for the prototype, paid per SMS from the Fast2SMS wallet. Email codes, Google and the `phone-login` function are removed. Sign-up, sign-in and forgot password now use Supabase's phone provider with a Send SMS hook. See `02-auth.md` (design) and `PHONE_AUTH.md` (go-live steps). The sign-in parts of this report below describe the email period.

All work is on branch `hardening`, **uncommitted** in the working tree, as asked. No SQL was run against
production, no history was rewritten, and nothing was pushed.

## Assumptions (no reply was given)

- Production Supabase project: `fulsknlolavjzutgafpr`.
- Sign-in changes from SMS codes to email codes and Google (SMS has no free tier). Existing phone + password
  accounts keep working through one Edge Function.

## Most important findings

1. **Critical, not in the plan:** anyone with the public anon key could **edit or delete every contractor's project
   history** through the `public_contractor_project_experiences` view. Fixed in the migration, and a stand-alone
   script (`supabase/deploy/2026-12-free-hardening/00_emergency_experiences_view.sql`) can be run **today**.
2. **Secrets in git history:** a Fast2SMS API key (commit `3d4603a`) and the release keystore password. Revoke the
   key and change the password (MANUAL_STEPS A11, C1). The keystore file itself was never committed.
3. **Account deletion did not work** for anyone who had ordered from a supplier, and the app reported success
   anyway; files, likes and comments were never removed. Fixed and tested.
4. **Phone numbers were visible as soon as a professional showed interest**, before the homeowner accepted. Now only
   after acceptance (`job_interests.status`).
5. Follows, saved posts and liked jobs lived only in one browser and leaked between accounts on a shared phone. Now
   in the database, private to the owner, with a one-time import.

## What changed, by phase

| Phase | Result | Doc |
|---|---|---|
| 0 | Inventory, assumptions, plan corrections | 00-inventory.md |
| 2 | SMS/Fast2SMS and all Netlify functions removed; email codes, Google, Turnstile; `phone-login` Edge Function; no account enumeration | 02-auth.md |
| 3 | RLS tightened (views, job interests, notifications, project status, public profiles as a synced table) | 03-rls.md |
| 4 | Uploads compressed in the browser (WebP + thumbnails), bucket limits, per-user quotas, base64 refused, orphan clean-up and base64 migration scripts | 04-storage.md |
| 5 | `updated_at`, range checks, FK indexes, audit log, daily write limits, server-side profile views, `app_config`, pg_cron housekeeping, encrypted daily backups in GitHub Actions | 05-database.md |
| 6 | `contractor_follows`, `saved_items`, import from old devices; availability from the database; one role helper | 06-client-state.md |
| 7 | No hard-coded signing password, release fails without signing, R8 on, backups off, HTTPS-only, OAuth deep link and App Links | 07-android.md |
| 8 | Real account deletion, data export, push notifications (FCM, off until configured), self-hosted error reports, update prompt, smaller first bundle | 08-app-platform.md |
| 9 | CI: secret scan and Android build jobs; Dependabot; uptime monitoring guide; secrets and large-file report | 09-ci-ops.md |
| 10 | All untyped database calls (`supabase as any`) removed; unit tests for the new client logic; docs | this file |

New migrations (all idempotent, applied in order by `supabase db push`):
`20261210100000_free_auth`, `…200000_rls_tightening`, `…300000_storage_limits`,
`…400000_integrity_and_maintenance`, `…500000_user_state`, `…600000_app_platform`, and
`20261212000000_bug_reports` (added later: bug reports from Settings now reach the admin Bugs tab; see below).

## Later fix: bug reports did not reach the admin

Settings saved a bug report in the reporter's browser and in a notification addressed to the reporter, and ignored
every database error, so admins rarely saw it. Reports are now `support_tickets` rows with category "Bug Report"
(`src/services/bugReportService.ts`), which admins already read and manage. The Bugs tab reads them, plus old
`bug_report` notifications; the Support tab leaves them out. A failed save now shows an error, a new ticket always
starts open without an admin reply, and short fields have length limits. Tests: `tests/security/bug-reports.test.ts`
(5); the full suite is 132 / 132.

## Verification (local, at the end)

| Check | Result |
|---|---|
| `npx supabase db reset` (baseline + all migrations from empty) | OK |
| Security tests `bash scripts/test-security-local.sh` | **127 / 127** pass (10 files) |
| Unit tests `npm test` | **71 / 71** pass (8 files) |
| `npm run typecheck` | 0 errors |
| `npm run lint` | 0 errors, 52 warnings (all pre-existing; was 55) |
| `npm run build` | OK. Entry chunk **1,210 KB → 576 KB** (163 KB gzipped) |
| `types.ts` vs schema | identical |
| Supabase advisor (splinter) | **0 ERROR**. WARN: 57 multiple permissive policies (performance only), 17 definer functions callable by signed-in users and 2 by anonymous users (all intended and checked), 17 unused indexes (empty local DB) |
| `npx cap sync android` + `./gradlew assembleDebug` | OK (39 MB APK) |
| `./gradlew assembleRelease` without signing | fails with a clear message (intended) |
| Signed, minified release with a throw-away key | OK (31.9 MB), key and APK deleted |
| Edge Functions in the local runtime | `health` 200; `send-push` 503 when not configured, 405 for GET |

Not verified here: the release build on a real phone, Google sign-in and push end to end (need your Google and
Firebase projects), `deno check` (Deno is not installed locally; CI runs it).

## Trade-offs (things that could not be done for free, or were chosen deliberately)

- **Phone-only legacy accounts that forget their password** cannot reset it by SMS any more. They sign in with
  Google or an email code if they have an email, or contact support.
- **Leaked-password protection** is a Pro feature; password rules and rate limits are used instead.
- **Image transformations** are paid; thumbnails are made in the browser before upload.
- **Email sending** relies on Brevo's free 300 emails a day.
- **Native Java crashes** are not reported (web errors are). Firebase Crashlytics is free and can be added later.
- **Offline query cache** not added: it would keep other people's contact details on shared phones.
- **GitHub disables scheduled workflows** after 60 days without commits; re-enable backups and keep-alive if that
  happens (GitHub emails you).
- `PricingModal` promises "WhatsApp & SMS alerts". Both are paid; nothing sends them today. Change the wording, or
  point it at push notifications once B1 is done.

## Your to-do list

`docs/hardening/MANUAL_STEPS.md`, in order. The short version:
1. **Today:** run `00_emergency_experiences_view.sql`; revoke the Fast2SMS key; change the keystore password.
2. Deploy day: Brevo SMTP, templates, URLs, Google, Turnstile, Netlify env, Edge Functions, `db push` and the
   frontend together (`supabase/deploy/2026-12-free-hardening/README.md`).
3. Android: App Links fingerprint, release build, then `min_supported_app_version`.
4. Optional: push notifications (Firebase), UptimeRobot, delete the unused 21 MB video.

## Suggested commits (not made)

The working tree has 116 changed paths. If you want them as reviewable commits, one per phase works well, for
example `git add supabase/migrations/20261210500000_user_state.sql src/services/saved* … && git commit`.
`android/app/capacitor.build.gradle` and `android/capacitor.settings.gradle` were regenerated by `cap sync` and
belong with the Android commit.

## Follow-ups worth doing next

1. Move feed posts out of `contractor_profiles.reference_contacts` (JSON, now capped at 2 MB) into a `feed_posts`
   table. That removes whole-JSON rewrites (availability, posts) and makes feed queries and RLS simpler.
2. Split the largest pages (`JobBoard.tsx` 5,154 lines, `ContractorDashboard.tsx` 3,282, `ContractorProfile.tsx`
   2,145) and remove the remaining 255 `as any` casts, starting with `ContractorProfile.tsx` (45).
3. Merge the 57 overlapping permissive policies table by table (performance only).
