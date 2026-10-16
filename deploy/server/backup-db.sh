#!/usr/bin/env bash
# Daily production database backup (owner decision 2026-10-16), run by a hosting-panel cron job:
#   /usr/local/bin/bash /home/citymody/babykangaroo.shop/deploy-state/backup-db.sh
# Writes backups/db/daily-<date>.sql.gz (owner-only) and keeps the 14 newest daily backups; the backups made
# before updates, syncs and data changes are kept separately by their own scripts.
set -euo pipefail
APP_ROOT=/home/citymody/babykangaroo.shop
PATH="/usr/local/php83/bin:/usr/local/bin:/usr/bin:/bin"
cd "$APP_ROOT"
install -d -m 700 backups/db
umask 077
file="backups/db/daily-$(date -u +%Y%m%d).sql.gz"
wp --path=wp db export - --skip-plugins --skip-themes | gzip -9 > "$file.tmp"
mv -f "$file.tmp" "$file"
{ ls -1t backups/db/daily-*.sql.gz 2>/dev/null || true; } | tail -n +15 | xargs -r rm -f --
