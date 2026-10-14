#!/usr/bin/env bash
# Restart the hosting panel's managed Node.js app so it loads the release behind www/current.
# Requires ADM_TOOLS_API_TOKEN (secret) and ADM_TOOLS_HOST_ID (the babykangaroo.shop site ID).
set -euo pipefail

: "${ADM_TOOLS_API_TOKEN:?ADM_TOOLS_API_TOKEN is required}"
: "${ADM_TOOLS_HOST_ID:?ADM_TOOLS_HOST_ID is required}"

response="$(curl --fail-with-body --silent --show-error --request POST \
  --header "Authorization: Bearer $ADM_TOOLS_API_TOKEN" \
  --data "host_id=$ADM_TOOLS_HOST_ID" \
  https://adm.tools/action/hosting/account/nodejs/reload/)"
node -e 'const r = JSON.parse(process.argv[1]); if (!r.result) { console.error("Node.js reload failed"); process.exit(1); }' "$response"
echo "Managed Node.js reloaded."
