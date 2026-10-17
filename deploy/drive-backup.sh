#!/usr/bin/env bash
# Production database backups live in Google Drive only (owner decision 2026-10-17): nothing is written on the
# server. The dump streams over SSH to a private temporary file here, is uploaded with rclone and then deleted.
#
#   deploy/drive-backup.sh backup <label>      dump production → Drive db/<label>-<UTC stamp>.sql.gz; prints the name
#   deploy/drive-backup.sh daily               backup "daily"; daily dumps older than 30 days are removed from Drive
#   deploy/drive-backup.sh list                backups in Drive, newest first
#   deploy/drive-backup.sh restore <file> --confirm babykangaroo.shop
#                                              import a Drive backup into production (destructive)
#
# Remote: rclone remote "bk-drive" (Google Drive, scope drive.file), folder BabyKangaroo/backups; override with
# BK_DRIVE (e.g. BK_DRIVE=other:Folder). One-time setup on this computer: rclone config create bk-drive drive scope=drive.file
set -euo pipefail

readonly HOST=babykangaroo
readonly APP_ROOT=/home/citymody/babykangaroo.shop
readonly DRIVE="${BK_DRIVE:-bk-drive:BabyKangaroo/backups}/db"
readonly COMMAND="${1:-}"

command -v rclone >/dev/null || { echo "rclone is not installed." >&2; exit 1; }
rclone lsd "${DRIVE%%:*}:" >/dev/null 2>&1 || { echo "rclone remote ${DRIVE%%:*} is not set up (see the header of $0)." >&2; exit 1; }

temp_dir() { # Owner-only scratch directory, removed on exit.
  umask 077
  TMP="$(mktemp -d)"
  trap 'rm -rf "$TMP"' EXIT
}

backup() {
  local label="$1" name stamp
  [[ "$label" =~ ^[a-z0-9-]+$ ]] || { echo "Label: lowercase letters, digits and dashes." >&2; exit 2; }
  stamp="$(date -u +%Y%m%dT%H%M%SZ)"
  name="$label-$stamp.sql.gz"
  temp_dir
  ssh "$HOST" "cd $APP_ROOT && wp --path=wp db export - --skip-plugins --skip-themes | gzip -9" > "$TMP/$name"
  gzip -t "$TMP/$name" || { echo "The dump is damaged; nothing uploaded." >&2; exit 1; }
  [[ "$(gzip -dc "$TMP/$name" | tail -c 200)" == *"Dump completed"* ]] || { echo "The dump is incomplete; nothing uploaded." >&2; exit 1; }
  rclone copyto "$TMP/$name" "$DRIVE/$name"
  # Read back: the Drive copy must have the same size before the local copy is deleted.
  [[ "$(rclone size --json "$DRIVE/$name" | python3 -c 'import json,sys; print(json.load(sys.stdin)["bytes"])')" == "$(stat -c %s "$TMP/$name")" ]] \
    || { echo "Drive copy of $name does not match; check Drive." >&2; exit 1; }
  echo "$name"
}

case "$COMMAND" in
  backup) backup "${2:?usage: backup <label>}" ;;
  daily)
    backup daily
    rclone delete "$DRIVE" --include 'daily-*.sql.gz' --min-age 30d
    ;;
  list) rclone lsl "$DRIVE" | sort -k2,3r ;;
  restore)
    file="${2:?usage: restore <file> --confirm babykangaroo.shop}"
    [[ "${3:-}" == --confirm && "${4:-}" == babykangaroo.shop ]] || { echo "Destructive: add --confirm babykangaroo.shop" >&2; exit 2; }
    [[ "$file" =~ ^[A-Za-z0-9._-]+\.sql\.gz$ ]] || { echo "Give a file name from: $0 list" >&2; exit 2; }
    temp_dir
    rclone copyto "$DRIVE/$file" "$TMP/$file"
    gzip -t "$TMP/$file"
    gunzip -c "$TMP/$file" | ssh "$HOST" "cd $APP_ROOT && wp --path=wp db import - --skip-plugins --skip-themes && wp --path=wp cache flush"
    echo "restored $file"
    ;;
  *) sed -n '2,13p' "$0" >&2; exit 2 ;;
esac
