#!/usr/bin/env bash
# WordPress core and plugin versions after go-live (owner decision 2026-10-16): update and test locally, pin the
# versions in Git, then put production on exactly those versions. Databases are never synchronised.
#
#   deploy/update-wordpress.sh pin                 write deploy/wordpress-versions.json from the local site
#   deploy/update-wordpress.sh status              local, pinned and production versions side by side (read-only)
#   deploy/update-wordpress.sh apply               production: back up the database, install the pinned versions
#                                                  (committed manifest), run database updates, health check
#   deploy/update-wordpress.sh rollback <git-ref>  production: install the versions pinned at <git-ref>
#   deploy/update-wordpress.sh restore-db <file> --confirm babykangaroo.shop
#                                                  production: import a backup from backups/db (destructive)
#
# Typical update: wp plugin update … / wp core update locally → test the shop → pin → PR → merge → apply.
set -euo pipefail

readonly HOST=babykangaroo
readonly APP_ROOT=/home/citymody/babykangaroo.shop
readonly SITE_URL=https://babykangaroo.shop
readonly ROOT="$(cd "$(dirname "$0")/.." && pwd)"
readonly MANIFEST=deploy/wordpress-versions.json
readonly COMMAND="${1:-}"
cd "$ROOT"

local_versions() { # JSON {core, plugins} of the local site (installed plugins, no must-use or drop-ins)
  local core plugins
  core="$(wp --path=wp core version)"
  plugins="$(wp --path=wp plugin list --status=active,inactive --fields=name,version --format=json)"
  python3 -c 'import json,sys; print(json.dumps({"core": sys.argv[1], "plugins": {p["name"]: p["version"] for p in sorted(json.loads(sys.argv[2]), key=lambda p: p["name"])}}, indent=2))' "$core" "$plugins"
}

production_versions() {
  ssh "$HOST" "cd $APP_ROOT/wp && printf '%s\n' \"\$(wp core version)\" && wp plugin list --status=active,inactive --fields=name,version --format=json" 2>/dev/null |
    python3 -c 'import json,sys; lines=sys.stdin.read().split("\n",1); print(json.dumps({"core": lines[0].strip(), "plugins": {p["name"]: p["version"] for p in sorted(json.loads(lines[1]), key=lambda p: p["name"])}}, indent=2))'
}

plugins_arg() { python3 -c 'import json,sys; print(" ".join(f"{n}:{v}" for n, v in json.loads(sys.stdin.read())["plugins"].items()))'; }
core_arg() { python3 -c 'import json,sys; print(json.loads(sys.stdin.read())["core"])'; }

# Installs a manifest (JSON on stdin) on production after a database backup, then checks the site.
install_on_production() {
  local manifest core plugins stamp
  manifest="$(cat)"
  core="$(core_arg <<<"$manifest")"; plugins="$(plugins_arg <<<"$manifest")"
  stamp="$(date -u +%Y%m%dT%H%M%SZ)"
  scp -q deploy/server/wordpress-versions.sh "$HOST:$APP_ROOT/deploy-state/wordpress-versions.sh"
  # ssh joins its arguments into one command line: quote them, or the space-separated plugin list splits.
  ssh "$HOST" "$(printf '%q ' bash -s -- "$APP_ROOT" "$stamp" "$core" "$plugins")" <<'REMOTE'
set -euo pipefail
APP_ROOT="$1"; STAMP="$2"; CORE="$3"; PLUGINS="$4"
cd "$APP_ROOT"
install -d -m 700 backups/db
wp --path=wp db export - --skip-plugins --skip-themes | gzip -9 > "backups/db/before-update-$STAMP.sql.gz"
chmod 600 "backups/db/before-update-$STAMP.sql.gz"
echo "backup: backups/db/before-update-$STAMP.sql.gz"
{ ls -1t backups/db/before-update-*.sql.gz 2>/dev/null || true; } | tail -n +6 | xargs -r rm -f --
. deploy-state/wordpress-versions.sh
install_wordpress_versions "$APP_ROOT/wp" "$CORE" "$PLUGINS"
REMOTE
  # Read back: production must now run exactly the manifest's versions.
  [[ "$(production_versions)" == "$manifest" ]] || { echo "Production does not match the manifest after the update; see deploy/update-wordpress.sh status." >&2; exit 1; }
  set -a; . wp/.env; set +a
  BASIC_AUTH="${DOMAIN_LOGIN:+$DOMAIN_LOGIN:$DOMAIN_PASSWORD}" deploy/healthcheck.sh "$SITE_URL" / /catalog /cart /account/login ||
    { echo "Health check failed. Roll back with: deploy/update-wordpress.sh rollback <previous git ref>; database backup: before-update-$stamp.sql.gz" >&2; exit 1; }
  echo "production on WordPress $core; database backup before-update-$stamp.sql.gz"
}

case "$COMMAND" in
  pin)
    local_versions > "$MANIFEST"
    echo "pinned: $(core_arg < "$MANIFEST") with $(plugins_arg < "$MANIFEST" | wc -w) plugins in $MANIFEST"
    ;;
  status)
    python3 - "$(local_versions)" "$(cat "$MANIFEST")" "$(production_versions)" <<'PY'
import json, sys
local, pinned, prod = (json.loads(arg) for arg in sys.argv[1:4])
rows = [("WordPress core", local["core"], pinned["core"], prod["core"])]
for name in sorted(set(local["plugins"]) | set(pinned["plugins"]) | set(prod["plugins"])):
    rows.append((name, local["plugins"].get(name, "-"), pinned["plugins"].get(name, "-"), prod["plugins"].get(name, "-")))
print(f"{'':28} {'local':12} {'pinned':12} {'production':12}")
for name, *values in rows:
    print(f"{name:28} {values[0]:12} {values[1]:12} {values[2]:12}{'' if len(set(values)) == 1 else '  ← differs'}")
PY
    ;;
  apply)
    git diff --quiet HEAD -- "$MANIFEST" || { echo "Commit $MANIFEST first: production gets the committed versions only." >&2; exit 1; }
    [[ "$(local_versions)" == "$(cat "$MANIFEST")" ]] || { echo "The local site is not on the pinned versions; update and test locally, then pin." >&2; exit 1; }
    git show "HEAD:$MANIFEST" | install_on_production
    ;;
  rollback)
    ref="${2:?usage: rollback <git-ref>}"
    git show "$ref:$MANIFEST" | install_on_production
    ;;
  restore-db)
    file="${2:?usage: restore-db <backup file> --confirm babykangaroo.shop}"
    [[ "${3:-}" == --confirm && "${4:-}" == babykangaroo.shop ]] || { echo "Destructive: add --confirm babykangaroo.shop" >&2; exit 1; }
    [[ "$file" =~ ^[A-Za-z0-9._-]+\.sql\.gz$ ]] || { echo "Give the file name from backups/db" >&2; exit 1; }
    ssh "$HOST" "cd $APP_ROOT && gunzip -c backups/db/$file | wp --path=wp db import - --skip-plugins --skip-themes && wp --path=wp cache flush"
    echo "restored backups/db/$file"
    ;;
  *)
    sed -n '2,13p' "$0" >&2
    exit 2
    ;;
esac
