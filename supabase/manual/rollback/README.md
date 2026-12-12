# Rolling back the security-hardening phases

Code: every phase is one commit on `security-hardening`; `git revert <sha>` undoes it.
Database: migrations are forward-only. These scripts undo the **availability** impact of a phase
without re-opening the critical holes. Run them in the SQL editor only if production is broken.

| Phase | DB rollback | Notes |
|---|---|---|
| 1 — lockdown | none (do not restore purge/reset functions) | If a flow breaks, add a narrowly scoped policy for that flow instead. |
| 2 — server auth | none needed: the new tables/functions are unused by the old frontend. The old OTP SQL functions are intentionally not restored. | Reverting the frontend without Phase 2 leaves forgot-password broken. That is safer than restoring a reset-anyone function. |
| 3 — data exposure | `phase3.sql` | Re-exposes PII. Emergency only. |
| 4 — storage | `phase4.sql` | Restores public read of `contractor-uploads`. KYC files stay private. |
