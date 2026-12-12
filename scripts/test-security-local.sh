#!/usr/bin/env bash
# Runs the RLS / auth / storage attack tests against the LOCAL Supabase stack.
#   npx supabase start        (once)
#   bash scripts/test-security-local.sh [vitest args...]
# Credentials are read from `supabase status` and passed via the environment; nothing is printed.
set -euo pipefail
cd "$(dirname "$0")/.."

status_env="$(npx supabase status -o env 2>/dev/null)"
get() { printf '%s\n' "$status_env" | sed -nE "s/^$1=\"?([^\"]*)\"?$/\1/p" | head -1; }

export SUPABASE_TEST_URL="$(get API_URL)"
export SUPABASE_TEST_ANON_KEY="$(get ANON_KEY)"
export SUPABASE_TEST_SERVICE_ROLE_KEY="$(get SERVICE_ROLE_KEY)"
export SUPABASE_TEST_DB_URL="$(get DB_URL)"
export SUPABASE_TEST_FUNCTIONS_URL="$(get FUNCTIONS_URL)"
export SUPABASE_TEST_MAILPIT_URL="$(get MAILPIT_URL)"

if [ -z "$SUPABASE_TEST_URL" ] || [ -z "$SUPABASE_TEST_SERVICE_ROLE_KEY" ]; then
  echo "Local Supabase is not running. Start it with: npx supabase start" >&2
  exit 1
fi

npx vitest run -c vitest.security.config.ts "$@"
