# Phase 7: Android app (Capacitor 8)

## Findings and fixes

| # | Finding | Fix | File |
|---|---|---|---|
| 1 | **Release keystore password hard-coded** as a fallback and committed (commit `3d4603a`). The `.jks` file itself was never committed. | No fallback at all. Signing comes from `key.properties` outside git (`SCREWW_KEY_PROPERTIES` points to it) or from `SCREWW_STORE_FILE` / `SCREWW_STORE_PASSWORD` / `SCREWW_KEY_ALIAS` / `SCREWW_KEY_PASSWORD`. A release build without them **stops with an error** instead of producing an unsigned or wrongly signed file. | `android/app/build.gradle` |
| 2 | `android:allowBackup="true"`: app data was copied into Google Drive backups and to new phones. Older app versions kept the Supabase **refresh token** in WebView localStorage; Phase 2 moved it to Keystore-encrypted secure storage, but cached profile data, saved lists and any not-yet-migrated session still sit in plain WebView storage. | `allowBackup="false"`, `fullBackupContent="false"`, and `data_extraction_rules.xml` excluding everything (Android 12+). Users sign in again on a new phone. | `AndroidManifest.xml`, `res/xml/data_extraction_rules.xml` |
| 3 | No network security config: cleartext allowed by default on old Android, user-installed CAs trusted by the WebView in some setups. | Release: HTTPS only, system CAs only. Debug builds (separate file in `src/debug/`) allow http and user CAs for live reload and proxy debugging. | `res/xml/network_security_config.xml`, `src/debug/res/xml/…` |
| 4 | No intent filters: Google sign-in could not return to the app (`in.screww.app://auth/callback`), and email links / shared links opened the browser. | Custom-scheme filter for the OAuth callback only (`host=auth`, `path=/callback`). Verified App Links (`autoVerify`) for `https://screww.in` and `www` on the paths `src/lib/nativeAuth.ts` handles. | `AndroidManifest.xml` |
| 5 | No `assetlinks.json`, so App Links cannot verify. | `public/.well-known/assetlinks.json` (Netlify serves it with `Content-Type: application/json`, Phase 2). **Contains a placeholder**: put the Play app-signing SHA-256 in it (MANUAL_STEPS C2). | `public/.well-known/assetlinks.json` |
| 6 | `minifyEnabled false` for release. | R8 on (`minifyEnabled`, `shrinkResources`, `proguard-android-optimize.txt`), with keep rules for Capacitor plugins (found by annotation), Cordova and Firebase. Verified: a signed release built with a throw-away key (deleted afterwards). | `build.gradle`, `proguard-rules.pro` |
| 7 | `org.gradle.java.home=C:/PROGRA~1/…` in git: breaks every other machine and CI. | Removed; use `JAVA_HOME` or Android Studio's Gradle JDK (21). | `android/gradle.properties` |
| 8 | WebView debugging (`chrome://inspect`) | Already correct: Capacitor enables it only when the build is debuggable; release sets `debuggable false`. No change needed. | — |
| 9 | Navigation allow-list | Already correct: Capacitor opens any URL outside the app's own origin in the system browser (`server.allowNavigation` is empty), and `nativeAuth.ts` only routes in-app paths. Mixed content is off by default. No change needed. | — |

## Verified locally

- `npx cap sync android` and `./gradlew assembleDebug` → `app-debug.apk` (39 MB).
- `./gradlew assembleRelease` without signing details → fails with "Release signing is not configured" (as intended).
- `./gradlew assembleRelease` with a throw-away key → signed, R8-minified `app-release.apk` (31.9 MB). The key and APK were deleted.
- About 21 MB of each APK is `public/screww/7.mp4`, which **no code references** (see 09-ci-ops.md). Removing it roughly halves the download.
- Not verified: running the minified release on a phone. Before publishing, install it and test sign-in (email code, Google), the deep links, photo upload, and push if enabled.

## Rotate the keystore password (do this)

The password is public in git history. The key file was never committed, so the key itself is safe; changing the
password keeps app updates working (same key, same signature).

```bash
# in the folder that holds the keystore (NOT inside the repo)
keytool -list -keystore screww-release-key.jks          # shows the store type and alias
keytool -storepasswd -keystore screww-release-key.jks   # new store password
# JKS only (PKCS12 keystores use the store password for the key too, and this command is not needed):
keytool -keypasswd -alias screww-key -keystore screww-release-key.jks
```

Then create `key.properties` **outside the repo**, for example `C:\Users\<you>\.screww\key.properties`:

```properties
storeFile=C:/Users/<you>/.screww/screww-release-key.jks
storePassword=<new password>
keyAlias=screww-key
keyPassword=<new password>
```

and build with `SCREWW_KEY_PROPERTIES` set to that path (PowerShell: `$env:SCREWW_KEY_PROPERTIES="C:\Users\<you>\.screww\key.properties"`).
If you use Play App Signing (recommended, and the default for new apps), this keystore is only the **upload key**;
if it is ever lost or leaked, Play Console → App integrity → "Request upload key reset".

## Optional: remove the password from git history

Not needed once the password is changed. If you still want it gone (this rewrites history; everyone must re-clone):

```bash
pip install git-filter-repo
git clone --mirror <your-repo-url> screww-mirror && cd screww-mirror
printf '%s==>REMOVED\n' '<the old keystore password>' > ../replacements.txt
git filter-repo --replace-text ../replacements.txt
git push --force --mirror
```

The same pass can remove the old Fast2SMS key (09-ci-ops.md); revoke that key in any case.

## Release checklist

1. Bump `versionCode` and `versionName` in `android/app/build.gradle`.
2. `npm run build && npx cap sync android`, then `./gradlew bundleRelease` with signing set (above).
3. Upload the `.aab` to Play (internal testing first) and test on a phone.
4. After it is live, set `latest_app_version` in `app_config` (08-app-platform.md); raise `min_supported_app_version` only for breaking changes.
5. Old APKs signed with the leaked password: see MANUAL_STEPS A12.

## Rollback

`git checkout -- android/` restores the previous configuration (including the hard-coded fallback; not recommended).
