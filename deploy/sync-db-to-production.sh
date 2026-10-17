#!/usr/bin/env bash
# PRE-GO-LIVE ONLY: replace the production WordPress database and media with the local site.
#
#   deploy/sync-db-to-production.sh --confirm babykangaroo.shop
#
# Owner exception (2026-10-14) to the "never synchronize databases" rule, valid only until
# go-live. It refuses to run once deploy-state/GO-LIVE exists on the server; create that marker
# (`ssh babykangaroo touch /home/citymody/babykangaroo.shop/deploy-state/GO-LIVE`) at launch.
# Every run first backs up the production database to Google Drive (deploy/drive-backup.sh).
set -euo pipefail

readonly HOST=babykangaroo
readonly APP_ROOT=/home/citymody/babykangaroo.shop
readonly ROOT="$(cd "$(dirname "$0")/.." && pwd)"
readonly LOCAL_WP="$ROOT/wp"
# Local → production URLs. Longest/most specific first.
readonly REPLACEMENTS="https://wp.kangaroo.local=https://wp.babykangaroo.shop https://kangaroo.local=https://babykangaroo.shop http://localhost:3000=https://babykangaroo.shop"

[[ "${1:-}" == --confirm && "${2:-}" == babykangaroo.shop ]] || {
  echo "This REPLACES the production database. Run with: --confirm babykangaroo.shop" >&2; exit 2; }

if ssh "$HOST" test -e "$APP_ROOT/deploy-state/GO-LIVE"; then
  echo "Refusing: babykangaroo.shop is live (deploy-state/GO-LIVE exists). Use targeted changes instead." >&2
  exit 3
fi
ssh "$HOST" test -f "$APP_ROOT/wp/wp-config.php" || { echo "Run deploy/setup-server.sh first." >&2; exit 1; }

stamp="$(date -u +%Y%m%dT%H%M%SZ)"
dump="$(mktemp -d)/bk-$stamp.sql.gz"
trap 'rm -rf "$(dirname "$dump")"' EXIT

echo "Exporting local database…"
sessions="$(wp --path="$LOCAL_WP" db prefix)woocommerce_sessions"
# Local cart sessions stay local, but the (empty) table must exist on production for the cart to work.
{
  wp --path="$LOCAL_WP" db export - --exclude_tables="$sessions"
  wp --path="$LOCAL_WP" db export - --tables="$sessions" --no-data=1
} | gzip -9 > "$dump"

echo "Backing up production to Google Drive…"
backup="$("$ROOT/deploy/drive-backup.sh" backup before-sync)"

echo "Uploading…"
scp -q "$dump" "$HOST:$APP_ROOT/deploy-incoming/db-$stamp.sql.gz"
scp -q "$ROOT/deploy/server/sync-db.sh" "$HOST:$APP_ROOT/deploy-state/sync-db.sh"
ssh "$HOST" "$(printf '%q ' bash "$APP_ROOT/deploy-state/sync-db.sh" "$APP_ROOT" "$stamp" "$REPLACEMENTS")"  # ssh joins args; quote for the remote shell

echo "Syncing media and translations (no deletions)…"
rsync -az --exclude '.htaccess' "$LOCAL_WP/wp-content/uploads/" "$HOST:$APP_ROOT/wp/wp-content/uploads/"
[[ -d "$LOCAL_WP/wp-content/languages" ]] && rsync -az "$LOCAL_WP/wp-content/languages/" "$HOST:$APP_ROOT/wp/wp-content/languages/"
echo "Done. Production backup in Google Drive: $backup"
