#!/usr/bin/env bash
# Builds a LOCAL database that approximates production before the security
# hardening: every legacy SQL script applied in a plausible order (worst case:
# the most permissive scripts last). Used to prove the hardening migrations work
# no matter which legacy scripts production actually ran.
#
#   scripts/db/build-legacy-local.sh [git-ref-with-legacy-files]   (default: main)
#
# Requires: a running local Supabase stack (npx supabase start) and Docker.
# NEVER point this at a remote database.
set -uo pipefail

REF="${1:-main}"
DB_CONTAINER="${DB_CONTAINER:-$(docker ps --format '{{.Names}}' | grep '^supabase_db_' | head -1)}"
if [ -z "$DB_CONTAINER" ]; then echo "No local supabase_db_* container running" >&2; exit 1; fi

ROOT="$(git rev-parse --show-toplevel)"
cd "$ROOT"

LEGACY_FILES=(
  setup_database.sql
  supabase/migrations/20260326171758_b6409dfd-5b35-4cdb-bebe-7e15c4931486.sql
  supabase/migrations/20260326171826_017e4f71-4fc2-41dc-8bc5-1861ae536e63.sql
  supabase/migrations/20260326171850_b8cf2884-b6a7-43b9-bb5a-39ab35857d71.sql
  add_supplier_schema.sql
  supabase/migrations/20240328_create_supplier_materials.sql
  supabase/migrations/20240329_add_portfolio_to_profiles.sql
  supabase/migrations/20240329_create_supplier_requests.sql
  supabase/migrations/20240330_create_contractor_reviews.sql
  supabase/migrations/20240330_create_contractor_storage.sql
  supabase/migrations/20240401_optimize_supplier_performance.sql
  supabase/migrations/20240402_create_supplier_reviews.sql
  supabase/migrations/20260329_update_handle_new_user.sql
  supabase/migrations/20260330_add_contractor_details.sql
  supabase/migrations/20260330_add_customer_policy_to_supplier_requests.sql
  supabase/migrations/20260330_add_supplier_branding_fields.sql
  supabase/migrations/20260330_add_supplier_delivery_field.sql
  supabase/migrations/20260330_fix_trigger_final.sql
  supabase/migrations/20260402_add_contact_fields_to_project_requests.sql
  supabase/migrations/20260403_add_bio_to_supplier_profiles.sql
  supabase/migrations/20260403_expand_project_requests_status_check.sql
  supabase/migrations/20260404_add_areas_served_to_supplier_profiles.sql
  supabase/migrations/20260524_update_trigger_approval.sql
  supabase/migrations/20260820_create_job_posts.sql
  supabase/migrations/20260824_create_notifications_and_analytics.sql
  supabase/migrations/20261031_make_admin_7032964717.sql
  supabase/migrations/20261101_create_contractor_project_experiences.sql
  fix_relationship.sql
  fix_admin_bug.sql
  fix_visibility.sql
  fix_supplier_visibility.sql
  fix_job_interests_rls.sql
  fix_account_phone_number.sql
  create_otp_table.sql
  supabase/migrations/20261102_enhance_reset_password.sql
  supabase/migrations/20261104_create_otp_verifications_and_secure_reset.sql
  supabase/migrations/20261104_dpdp_user_privacy_and_deletion.sql
  supabase/migrations/COMBINED_20261104_BACKEND_FIXES.sql
  supabase/migrations/20261114_secure_otp_verifications.sql
  supabase/migrations/20261114_secure_roles_and_profiles.sql
  fix_rls_security.sql
  fix_contractor_persistence_and_profiles.sql
  make_admin_7032964717.sql
  supabase/migrations/20261117_allow_phone_lookup_and_session_restore.sql
  supabase/migrations/ensure_contractor_uploads_bucket.sql
  clean_launch_data.sql
)

psql_exec() {
  docker exec -i "$DB_CONTAINER" psql -U postgres -d postgres -q -v ON_ERROR_STOP=0 2>&1
}

for f in "${LEGACY_FILES[@]}"; do
  sql="$(git show "$REF:$f" 2>/dev/null)" || { echo "SKIP (not in $REF): $f"; continue; }
  out="$(printf '%s\n' "$sql" | psql_exec | grep -E 'ERROR' || true)"
  if [ -n "$out" ]; then
    echo "-- $f"; echo "$out" | sed 's/^/   /' | head -5
  else
    echo "ok $f"
  fi
done
