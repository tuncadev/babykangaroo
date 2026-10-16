#!/usr/bin/env bash
# Manual production release from this machine, using the same server-side checks as CI.
#
#   deploy/release-local.sh next|wp            release the committed HEAD
#   deploy/release-local.sh launcher           rewrite the storefront launcher, restart Node.js
#
# Use when GitHub deploys are disabled or unavailable. Requires a clean tree for the released
# part, so every release maps to a commit. release.sh smoke-tests/lints before the atomic switch.
set -euo pipefail

readonly HOST=babykangaroo
readonly APP_ROOT=/home/citymody/babykangaroo.shop
readonly ROOT="$(cd "$(dirname "$0")/.." && pwd)"
readonly THEME=wp/wp-content/themes/babykangaroo
readonly COMPONENT="${1:-}"
export PATH="/home/strangedenial/.local/share/mise/installs/node/latest/bin:$PATH"

cd "$ROOT"
sha="$(git rev-parse HEAD)"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

restart_node() { # The panel supervisor restarts the storefront within seconds after the process exits.
  ssh "$HOST" "pkill -u citymody -f '[b]abykangaroo.shop/www/' || true"
  echo "Node.js restarted by the hosting panel supervisor."
}

upload_and_activate() {
  local name="$1-$sha"
  (cd "$work" && tar -C pkg -czf "$name.tar.gz" . && sha256sum "$name.tar.gz" > "$name.tar.gz.sha256")
  scp -q "$work/$name.tar.gz" "$work/$name.tar.gz.sha256" "$HOST:$APP_ROOT/deploy-incoming/"
  scp -q deploy/server/release.sh "$HOST:$APP_ROOT/deploy-state/release.sh"
  ssh "$HOST" "bash $APP_ROOT/deploy-state/release.sh $1 activate $sha"
}

prune() { # Keep current, previous and one older release (same as CI).
  ssh "$HOST" "bash $APP_ROOT/deploy-state/release.sh $1 prune $sha"
}

case "$COMPONENT" in
  next)
    [[ -z "$(git status --porcelain -- next deploy)" ]] || { echo "Commit next/ and deploy/ changes first." >&2; exit 1; }
    (cd next && npm run build)
    mkdir -p "$work/pkg/.next"
    # The standalone build copies the local .env; production settings come from shared/next.env.production.
    rsync -a --exclude '.env' --exclude '.env.*' next/.next/standalone/ "$work/pkg/"
    cp -a next/.next/static "$work/pkg/.next/static"
    cp -a next/public "$work/pkg/public"
    upload_and_activate next
    restart_node
    prune next
    ;;
  wp)
    [[ -z "$(git status --porcelain -- "$THEME" wp/wp-content/mu-plugins deploy)" ]] || { echo "Commit theme, mu-plugin and deploy/ changes first." >&2; exit 1; }
    (cd "$THEME" && npm run build)
    git archive HEAD "$THEME" wp/wp-content/mu-plugins | tar -x -C "$work"
    mkdir -p "$work/pkg/themes" "$work/pkg/mu-plugins"
    rsync -a --exclude-from deploy/wp-release-exclude.txt "$work/$THEME/" "$work/pkg/themes/babykangaroo/"
    cp -a "$THEME/dist" "$work/pkg/themes/babykangaroo/dist"
    rsync -a --exclude-from deploy/wp-release-exclude.txt "$work/wp/wp-content/mu-plugins/" "$work/pkg/mu-plugins/"
    upload_and_activate wp
    ssh "$HOST" "cd $APP_ROOT/wp && wp eval 'echo get_option(\"stylesheet\"), PHP_EOL;'"
    prune wp
    ;;
  launcher)
    scp -q deploy/server/release.sh "$HOST:$APP_ROOT/deploy-state/release.sh"
    current="$(ssh "$HOST" "readlink $APP_ROOT/www/current")"
    ssh "$HOST" "bash $APP_ROOT/deploy-state/release.sh next launcher ${current##*/}"
    restart_node
    ;;
  *)
    echo "usage: deploy/release-local.sh next|wp|launcher" >&2
    exit 2
    ;;
esac
