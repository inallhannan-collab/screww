#!/usr/bin/env bash
# Gives the LOCAL send-sms function the local test hook secret ([auth.hook.send_sms] in
# supabase/config.toml) by writing it to supabase/functions/.env (git-ignored), which
# `npx supabase start` loads into the local edge runtime. Run it once before `npx supabase start`.
# Other lines in that file (a local Fast2SMS key, for example) are kept. Nothing is printed.
#
# Why not [edge_runtime.secrets] in config.toml: `supabase secrets set` also pushes that section
# to the linked hosted project, so the local test secret would replace production's real one
# and every production SMS would fail.
set -euo pipefail
cd "$(dirname "$0")/.."

secret="$(sed -nE 's/^secrets = "(v1,whsec_[^"]+)".*/\1/p' supabase/config.toml | head -1)"
if [ -z "$secret" ]; then
  echo "No local hook secret found in supabase/config.toml ([auth.hook.send_sms] secrets)." >&2
  exit 1
fi

env_file=supabase/functions/.env
touch "$env_file"
if grep -q '^SEND_SMS_HOOK_SECRET=' "$env_file"; then
  tmp="$(mktemp)"
  grep -v '^SEND_SMS_HOOK_SECRET=' "$env_file" > "$tmp" || true
  cat "$tmp" > "$env_file"
  rm -f "$tmp"
fi
# Start on a new line if the file does not end with one.
if [ -s "$env_file" ] && [ -n "$(tail -c1 "$env_file")" ]; then echo >> "$env_file"; fi
printf 'SEND_SMS_HOOK_SECRET=%s\n' "$secret" >> "$env_file"
echo "Local hook secret written to $env_file. Restart the local stack to load it."
