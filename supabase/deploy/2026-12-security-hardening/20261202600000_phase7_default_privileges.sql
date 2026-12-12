-- Phase 7 — privilege defaults (same statements as the end of the baseline migration).
-- RLS does not apply to TRUNCATE / TRIGGER, so clients must not hold them.
-- New functions are not executable by clients unless granted explicitly.
REVOKE TRUNCATE, TRIGGER ON ALL TABLES IN SCHEMA public FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE TRUNCATE, TRIGGER ON TABLES FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC, anon, authenticated;
