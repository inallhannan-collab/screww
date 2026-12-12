# Phase 8: app platform (all free)

Migration `supabase/migrations/20261210600000_app_platform.sql`, Edge Function `supabase/functions/send-push`,
tests `tests/security/phase8-platform.test.ts` (5).

## 1. Account deletion that really deletes

**Finding (plan said "check DeleteAccount.tsx").** Two real bugs:

1. `delete_user_account` (v1) failed for anyone who had ever placed a supplier order: `supplier_orders.customer_id`
   references `profiles` with no cascade and v1 never deleted those rows, so `DELETE FROM profiles` raised.
2. The page swallowed that error, then deleted a few tables directly from the browser and showed
   "permanently erased" anyway. The login, likes, comments, KYC rows, verified phones and every uploaded file stayed.

**Fix.**
- `delete_user_account` v2 also deletes feed likes and comments, supplier orders (as customer and supplier),
  KYC rows, verified phones, push tokens, saved items, follows, and profile views in both directions.
- `src/services/accountService.ts` `deleteMyAccount()`: deletes the user's files in `contractor-uploads` and
  `kyc-docs` through the Storage API (direct SQL deletes on storage are blocked by Supabase, on purpose), then calls
  the RPC. If the RPC fails, the page says the account is **still active**. Leftover files are caught by the orphan
  cleanup (Phase 4).
- Test: a user with likes, a comment, a supplier order, a follow, a saved item and a device token is deleted, and
  nothing of theirs remains (including `auth.users`).

## 2. Download my data

`export_my_data()` (SECURITY DEFINER, `auth.uid()` only, 5 per hour) returns every row about the caller as one JSON
document. Rows written by other people about the caller (reviews received, followers, profile views) are **counted,
not listed**, so the export never contains someone else's identity. Button: "Download a copy of my data" on
`/delete-account`. Privacy Policy updated (Right to Access, backup retention, new processors).

## 3. Push notifications (Firebase Cloud Messaging, free on the Spark plan)

```
notifications INSERT ──trigger notify_push──► pg_net POST {notification_id} + x-push-secret
      ──► Edge Function send-push ──► reads the notification + device_tokens (service role)
      ──► FCM HTTP v1 ──► phone. Dead tokens are deleted.
```

- Only the notification **id** travels to the function, and notifications older than 10 minutes are never sent,
  so a leaked webhook secret can at worst re-send a fresh notification to its own recipient.
- `device_tokens`: users can read and delete their own; writes only through `register_device_token()`, which moves a
  phone's token to whoever signed in last on it and keeps at most 10 devices per account. Sign-out unlinks the token.
- The trigger does nothing until both Vault secrets exist and never blocks the notification insert.
- App: `src/lib/push.ts`, started by `src/components/NativeAppServices.tsx` after sign-in. **Off unless the build
  has `VITE_PUSH_ENABLED=true`**, because `PushNotifications.register()` crashes the app when
  `google-services.json` is missing. A tap opens the notification's in-app link (paths starting with `/` only).

Setup (manual, see MANUAL_STEPS.md B1): Firebase project → `google-services.json` → service-account key as a
Supabase secret → webhook secret in Supabase secrets **and** Vault → deploy `send-push` → build the APK with
`VITE_PUSH_ENABLED=true`.

## 4. Crash and error reports (self-hosted, free)

No free third-party plan was needed: `report_client_error()` writes to `client_error_reports`.
- Sent: error message, stack, **path without query string or fragment** (they can hold one-time codes),
  platform, app version (`__APP_VERSION__`, from `VITE_APP_VERSION` or the Netlify commit), user id if signed in.
- Limits: 20 an hour per user or IP, 3000 an hour in total; 10 per browser session; kept 30 days
  (`run_app_housekeeping`, pg_cron 03:37 daily).
- Admins read them in the Supabase Table Editor, or:
  `select created_at, platform, app_version, route, message from client_error_reports order by created_at desc limit 50;`
- Hooked into `window.onerror`, `unhandledrejection` and the root error boundary.
- Native Java crashes (rare in a Capacitor app) are not captured. Firebase Crashlytics is free and can be added once
  `google-services.json` exists; not done here because it adds a Gradle plugin and SDK.

Anonymous IP limits now use `public.request_ip()`: `cf-connecting-ip` first (set by Cloudflare, cannot be forged),
then `x-real-ip`, then the first `x-forwarded-for` entry. The old code trusted the first `x-forwarded-for` entry,
which a client can set; profile-view counting and the Edge Functions' `clientIp()` were changed the same way.
Check once in production: see MANUAL_STEPS.md B4.

## 5. Update prompt

`NativeAppServices` (Android only) compares the installed version (`versionName`) with `app_config`:
- below `min_supported_app_version` → full-screen "Update required" with a Play Store button;
- below `latest_app_version` → a "New version available" banner the user can dismiss for the session.
On release, after the new build is live on Play:

```sql
update public.app_config set value = to_jsonb('1.0.4'::text) where key = 'latest_app_version';
-- only when old builds must stop working (breaking API change):
update public.app_config set value = to_jsonb('1.0.4'::text) where key = 'min_supported_app_version';
```

## 6. Smaller first download

`index` chunk was 1.21 MB. Feed and Contractors are now split out and prefetched after the first screen; vendor
libraries go into long-lived chunks (`vendor-react`, `vendor-supabase`, `vendor-radix`, `vendor-capacitor`,
`vendor-charts`), so an app update does not re-download them. Sizes: see the build output in the final report.

## Not done in this phase (and why)

| Item | Reason |
|---|---|
| Offline cache of React Query data | Persisting query data to localStorage would keep other people's phone numbers and project details on shared phones. The existing offline screen (MobileAppBridge + Network plugin) stays. |
| Camera through `@capacitor/camera` | Uploads use `<input type="file">`, which Capacitor's file chooser already serves from the gallery or the camera. The plugin is installed; switching every upload to it is optional and was not needed for security. Test a photo upload on a real phone before each release. |
| Consent banner | The site sets no advertising or analytics cookies; only necessary storage. The Privacy Policy covers it. Revisit if analytics is added. |

## Rollback

App: revert the files above. Database (this deletes tokens and error reports):

```sql
DROP TRIGGER IF EXISTS notify_push ON public.notifications;
DROP FUNCTION IF EXISTS public.notify_push();
DROP FUNCTION IF EXISTS public.register_device_token(text, text, text);
DROP TABLE IF EXISTS public.device_tokens;
DROP FUNCTION IF EXISTS public.report_client_error(text, text, text, text, text);
DROP TABLE IF EXISTS public.client_error_reports;
DROP FUNCTION IF EXISTS public.export_my_data();
SELECT cron.unschedule('screww-app-housekeeping');
DROP FUNCTION IF EXISTS public.run_app_housekeeping();
-- delete_user_account v1 is in 20261202000000_baseline.sql; v2 is a superset, keeping it is safe.
```
