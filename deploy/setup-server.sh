#!/usr/bin/env bash
# One-time, idempotent production setup for babykangaroo.shop. Run locally from the repository root.
#
#   deploy/setup-server.sh
#
# Creates the server layout, installs WordPress core and the exact local plugin versions,
# writes wp-config.php (Redis object cache, production hardening) and the storefront's shared
# environment file. Database credentials are read from wp/.env and sent over SSH stdin only.
# It never imports data; see sync-db-to-production.sh for that.
set -euo pipefail

readonly HOST=babykangaroo
readonly APP_ROOT=/home/citymody/babykangaroo.shop
readonly SITE_URL=https://babykangaroo.shop
readonly WP_URL=https://wp.babykangaroo.shop
readonly ROOT="$(cd "$(dirname "$0")/.." && pwd)"
readonly LOCAL_WP="$ROOT/wp"

set -a
# shellcheck disable=SC1091
. "$LOCAL_WP/.env"
set +a
: "${HOST_DATABASE:?}" "${HOST_DATABASE_NAME:?}" "${HOST_DATABASE_USER:?}" "${HOST_DATABASE_PASSWORD:?}"
# Optional pre-launch password protection for both domains; empty values remove it.
: "${DOMAIN_LOGIN:=}" "${DOMAIN_PASSWORD:=}"
# Private admin path (WP_ADMIN_SLUG); /wp-admin and /wp-login.php then redirect to the storefront.
: "${WP_ADMIN_SLUG:?WP_ADMIN_SLUG is required}"
# Outgoing mail through the shop mailbox's SMTP (mu-plugin babykangaroo-mail); an empty password turns it off.
: "${WP_SENDER_HOST:=}" "${WP_SENDER_EMAIL:=}" "${WP_SENDER_PASSWORD:=}"
# monopay token (mu-plugin babykangaroo-payments); empty removes it from wp-config.
: "${MONOBANK_API_TOKEN:=}"
smtp_port=465  # implicit TLS; the host also offers 587 (STARTTLS)
[[ ",${WP_SENDER_SMTP:-465}," == *,465,* ]] || smtp_port="$(printf '%s' "${WP_SENDER_SMTP}" | cut -d, -f1)"
[[ "$WP_ADMIN_SLUG" =~ ^[a-z0-9-]{4,40}$ ]] || { echo "WP_ADMIN_SLUG must be 4-40 chars of a-z, 0-9, -" >&2; exit 1; }

core_version="$(wp --path="$LOCAL_WP" core version)"
plugins="$(wp --path="$LOCAL_WP" plugin list --status=active,inactive --field=name --format=csv |
  while read -r name; do printf '%s:%s ' "$name" "$(wp --path="$LOCAL_WP" plugin get "$name" --field=version </dev/null)"; done)"
table_prefix="$(wp --path="$LOCAL_WP" config get table_prefix)"

# Secrets travel on stdin only; the remote script reads them before anything else.
scp -q "$ROOT/deploy/server/setup.sh" "$HOST:$APP_ROOT/setup.sh.tmp"
printf '%s\n%s\n%s\n%s\n%s\n%s\n%s\n%s\n%s\n%s\n%s\n' "$HOST_DATABASE" "$HOST_DATABASE_NAME" "$HOST_DATABASE_USER" "$HOST_DATABASE_PASSWORD" "$DOMAIN_LOGIN" "$DOMAIN_PASSWORD" "$WP_ADMIN_SLUG" "$WP_SENDER_HOST:$smtp_port" "$WP_SENDER_EMAIL" "$WP_SENDER_PASSWORD" "$MONOBANK_API_TOKEN" |
  ssh "$HOST" "$(printf '%q ' bash "$APP_ROOT/setup.sh.tmp" "$APP_ROOT" "$SITE_URL" "$WP_URL" "$core_version" "$table_prefix" "$plugins")"  # ssh joins args; quote for the remote shell
ssh "$HOST" rm -f "$APP_ROOT/setup.sh.tmp"
