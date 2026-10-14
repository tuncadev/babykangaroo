#!/usr/bin/env bash
# Remote half of deploy/sync-db-to-production.sh (pre-go-live only).
# Usage: sync-db.sh <app-root> <stamp> "<from=to> ..."
set -euo pipefail
APP_ROOT="$1"; STAMP="$2"; REPLACEMENTS="$3"
WP="$APP_ROOT/wp"
DUMP="$APP_ROOT/deploy-incoming/db-$STAMP.sql.gz"
wpc() { wp --path="$WP" "$@"; }

[[ ! -e "$APP_ROOT/deploy-state/GO-LIVE" ]] || { echo "Refusing: site is live." >&2; exit 3; }
[[ -f "$DUMP" ]] || { echo "Dump missing." >&2; exit 1; }
trap 'rm -f "$DUMP"' EXIT

# 1. Back up whatever production currently holds (skipped while the database is still empty).
install -d -m 750 "$APP_ROOT/backups/db"
if [[ -n "$(wpc db query 'SHOW TABLES' --skip-column-names --skip-plugins --skip-themes 2>/dev/null)" ]]; then
  wpc db export - --skip-plugins --skip-themes | gzip -9 > "$APP_ROOT/backups/db/before-sync-$STAMP.sql.gz"
  echo "Backed up production to backups/db/before-sync-$STAMP.sql.gz"
fi
# Keep the five most recent backups.
{ ls -1t "$APP_ROOT"/backups/db/before-sync-*.sql.gz 2>/dev/null || true; } | tail -n +6 | xargs -r rm -f --

# 2. Import and rewrite local URLs.
gunzip -c "$DUMP" | wpc db import - --skip-plugins --skip-themes
for pair in $REPLACEMENTS; do
  wpc search-replace "${pair%%=*}" "${pair#*=}" --all-tables-with-prefix --precise --recurse-objects \
    --skip-plugins --skip-themes --format=count | sed "s|^|${pair%%=*}: |;s|$| replacements|"
done

# 3. Production-only values that must not come from local.
secret="$(sed -n 's/^BABYKANGAROO_PREVIEW_SECRET=//p' "$APP_ROOT/shared/next.env.production")"
[[ -n "$secret" ]] && wpc option update babykangaroo_preview_secret "$secret" --skip-plugins --skip-themes >/dev/null
# Local REST keys belong to the local admin backend; never valid in production.
wpc db query "DELETE FROM $(wpc db prefix)woocommerce_api_keys" --skip-plugins --skip-themes
wpc option update blog_public 0 --skip-plugins --skip-themes >/dev/null  # Keep WordPress itself out of search engines.

# 4. Caches.
wpc plugin is-active redis-cache && wpc redis enable --force >/dev/null 2>&1 || true
wpc cache flush >/dev/null
wpc transient delete --all >/dev/null
wpc rewrite flush >/dev/null
echo "Production database replaced from local ($STAMP)."
