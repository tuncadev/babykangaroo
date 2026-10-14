#!/usr/bin/env bash
# Usage: healthcheck.sh <base-url> <path>...
# Passes when every path returns 2xx without an error page; retries for up to 6 minutes
# so a restarting Node.js process or a warming cache does not cause a false rollback.
# Optional BASIC_AUTH="user:password" for the pre-launch password protection.
set -euo pipefail

base="${1:?base URL required}"
shift
body="$(mktemp)"
trap 'rm -f "$body"' EXIT
auth=()
[[ -n "${BASIC_AUTH:-}" ]] && auth=(--user "$BASIC_AUTH")

for attempt in $(seq 1 36); do
  healthy=true
  for path in "$@"; do
    if ! curl --fail --silent --show-error --location --max-time 20 "${auth[@]}" --output "$body" "$base$path"; then
      healthy=false
      break
    fi
    if grep -q -i -E 'Application error: a server-side exception|Internal Server Error|There has been a critical error' "$body"; then
      echo "Error page at $path" >&2
      healthy=false
      break
    fi
  done
  if [[ "$healthy" == true ]]; then
    echo "Healthy after $attempt attempt(s)."
    exit 0
  fi
  sleep 10
done
echo "Health check failed for $base" >&2
exit 1
