# Phase 6 — Secrets & repo hygiene

## Secrets

- `.env` is ignored (`.env`, `.env.*`, except `.env.example`). This working copy's git history (created on
  2026-12-02) never contained it. `.env.example` lists variable names only.
- The Fast2SMS key was hardcoded in `netlify/functions/send-sms-otp.ts` and
  `supabase/functions/send-sms-otp/index.ts` (both deleted in Phase 2), along with a hardcoded publishable
  key and project URL. **Rotating the keys matters more than purging history.** Anything that was in a pushed
  commit must be treated as public.

### Purging old secrets from the GitHub repository history (run yourself, after rotating)

Do this in a **fresh mirror clone** of the original GitHub repository, not in this working copy:

```bash
pip install git-filter-repo
git clone --mirror https://github.com/<owner>/<repo>.git screww-mirror && cd screww-mirror

# 1) drop files that held secrets in any commit
git filter-repo --invert-paths --path .env --path netlify/functions/send-sms-otp.ts \
  --path supabase/functions/send-sms-otp/index.ts

# 2) scrub the literal key anywhere else it appeared
#    put the OLD Fast2SMS key (from the deleted send-sms-otp.ts) in place of <OLD_KEY>; never commit this file
printf '%s==>REMOVED\n' '<OLD_KEY>' > ../replacements.txt
git filter-repo --replace-text ../replacements.txt

# 3) optional: drop the large media from history too (≈80 MB)
git filter-repo --invert-paths --path "Screww designs/" --path "src/integrations/supabase/0411 (1).mp4" \
  --path "screww_photo_only_no_text (5)/" --path "SCREWW LOGO .png"

git push --force --mirror   # rewrites every branch and tag
```
Afterwards every collaborator must re-clone. GitHub may keep cached views of old commits and PRs. Contact
GitHub Support to purge them, or assume they stay visible (another reason to rotate first).

## Files moved out of the repository (still on disk, now untracked and ignored)

| Path | Size |
|---|---|
| `Screww designs/` (18 PNG/JPG + `7.mp4`) | ≈58 MB |
| `src/integrations/supabase/0411 (1).mp4` | 29 MB |
| `screww_photo_only_no_text (5)/` | 1.8 MB |
| `SCREWW LOGO .png` | 0.2 MB |

Nothing in `src/`, `index.html`, `public/` or the Android project references them. Upload them to your design
storage (Drive / Figma / a private bucket) and delete them locally when done. `test-data/` did not exist in
this copy. `public/screww/7.mp4` is used by the site and stays.

## Security headers (`netlify.toml`)

`Content-Security-Policy` (self + Supabase + unsplash images + the pincode API. No inline scripts: the boot
script moved to `public/boot.js`), `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`,
`Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` (camera, mic, geolocation, payment off),
`Strict-Transport-Security`, `Cross-Origin-Opener-Policy`. After deploying, open the site with DevTools and
check the console for CSP violations (for example a third-party image host that wasn't found in the code).

## npm audit

`npm audit fix` (non-breaking) applied. Remaining:

| Package | Severity | Where | Decision |
|---|---|---|---|
| `react-router(-dom)` 6.x | high (ReDoS), moderate (open redirect) | runtime | Fix needs v7 (major). The open-redirect path is closed in our code by `src/lib/safeRedirect.ts` (tested). ReDoS is client-side (self-DoS). **Plan the v7 upgrade.** |
| `zod` 3.x | high (memory exhaustion on huge inputs) | runtime (form validation in the browser) | Self-DoS only. The v4 upgrade is a breaking change. Do it with the Phase 8 refactor. |
| `tar` <8 | high | `@capacitor/cli` (build tool) | Moved `@capacitor/cli` to devDependencies. Fixed when Capacitor ships tar 8. |
| `tinypool` | critical | `vitest` (test runner) | Dev-only, runs only our own tests. Upgrade vitest 3 → 4 (major) separately. |
| `glob`, `minimatch`, `esbuild`, `postcss-selector-parser`, `@vitest/mocker` | moderate | dev tooling | Accept / upgrade with tooling. |
