# Phase 0: inventory (free-tier hardening, December 2026)

## Ground rules used throughout

- Production is `fulsknlolavjzutgafpr` (from `.env`, the old Netlify functions and the dashboard comments in the
  old SQL files). The local stack uses `supabase/config.toml` (`exxhpzetfluoacelslig`) on ports 55320–55329.
- Nothing was run against production. Every database finding was reproduced on the local stack built from
  `supabase/migrations/` (the baseline is the schema the December deploy produces), then fixed in a new migration
  and covered by a test in `tests/security/`.
- Assumptions taken without a reply: production is the project above, and sign-in moves from SMS codes to email
  codes plus Google (SMS has no free tier).

## Stack

React 18 + Vite + TypeScript (strict) on Netlify (static only after this work), Supabase free plan (Postgres,
Auth, Storage, Realtime, Edge Functions), Capacitor 8 Android app `in.screww.app`.

## Paid or unsafe dependencies found

| Item | Status |
|---|---|
| Fast2SMS (pay per SMS) | Removed (Phase 2). Key in git history: revoke (MANUAL_STEPS A11). |
| Supabase image transformations (Pro) | Not used; thumbnails are made in the browser (Phase 4). |
| Leaked-password protection (Pro) | Not available on free; password rules and rate limits instead. |
| "WhatsApp & SMS alerts" promised in `PricingModal` | Would need a paid provider. Free alternative implemented: push notifications (Phase 8). Change the wording or remove the promise. |

## Findings by phase

| Phase | Main findings | Doc |
|---|---|---|
| 2 | SMS OTP through Netlify functions with the service-role key; sign-up revealed existing accounts | 02-auth.md |
| 3 | **Critical, not in the plan:** anonymous write/delete through `public_contractor_project_experiences`; phone numbers visible on interest (before acceptance); notification phishing links; project status markers settable by either side | 03-rls.md |
| 4 | Images stored as base64 inside rows; no size/type/quota limits on uploads; orphaned files | 04-storage.md |
| 5 | No `updated_at` maintenance, no range checks, missing FK indexes, no audit log, no write limits, profile views forgeable | 05-database.md |
| 6 | Follows, saved items and likes only in one browser's localStorage; shared-device leak; role from user-editable metadata | 06-client-state.md |
| 7 | Keystore password committed; backups on; no network config; no deep links; no minification | 07-android.md |
| 8 | Account deletion silently failed for users with supplier orders and left files, likes, comments; no data export; no push; no error reporting | 08-app-platform.md |
| 9 | No secret scan, no Android CI, no dependency updates; 21 MB unused video in every APK | 09-ci-ops.md |

## Where the plan was wrong or incomplete

1. The plan did not list the writable experiences view (the most serious hole found).
2. Contractor availability was already stored in the database; the bug was the client preferring its cache.
3. `user_metadata.role` checks were UI-only (RLS already enforced roles); still replaced for consistency.
4. WebView debugging and navigation were already safe by Capacitor defaults; no change needed.
5. Offline persistence of query data was not added: it would keep other people's contact details on shared phones.
