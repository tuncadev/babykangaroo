#!/usr/bin/env bash
# Unrun preparation. No default execution path.
set -euo pipefail
umask 077
if [[ $# != 4 || $1 != --authorized-local-human-review ]]; then
  printf 'Usage: bash preview.sh --authorized-local-human-review MODE CERT KEY\n' >&2
  exit 2
fi
mode=$2; cert=$(realpath -e -- "$3"); key=$(realpath -e -- "$4")
case "$mode" in normal|missing-options|missing-1651|unavailable-1651|backorder-to-instock-1651|legacy-options) ;; *) exit 2;; esac
[[ -f $cert && -f $key && $(stat -c %a -- "$key") == 600 ]]
here=$(cd -- "$(dirname -- "$0")" && pwd -P)
root=$(cd -- "$here/../../.." && pwd -P)
next="$root/next"
node_bin=$(realpath -e -- "$(command -v node)")
[[ -f "$next/.next/standalone/server.js" && -d "$next/.next/static" && -d "$next/public" && -x $node_bin ]]
for tree in "$next/.next/standalone" "$next/.next/static" "$next/public"; do
  if [[ $(find "$tree" \( -iname '.env*' -o -iname '*.pem' -o -iname '*.key' \) -print -quit) ]]; then
    printf 'Unexpected credential-shaped file in preview input; stopping.\n' >&2
    exit 3
  fi
done
scratch=$(mktemp -d /tmp/bk-variant-review.XXXXXXXX)
pid=
cleanup() {
  if [[ -n $pid ]]; then kill "$pid" 2>/dev/null || true; wait "$pid" 2>/dev/null || true; fi
  rm -rf -- "$scratch"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
cp -a -- "$next/.next/standalone" "$scratch/app"
mkdir -p -- "$scratch/app/.next"
cp -a -- "$next/.next/static" "$scratch/app/.next/static"
cp -a -- "$next/public" "$scratch/app/public"
cp -- "$here/catalog_fixture.py" "$scratch/catalog_fixture.py"
bwrap --unshare-user --unshare-net --unshare-pid --unshare-ipc --die-with-parent --new-session \
  --ro-bind /usr /usr --ro-bind-try /lib /lib --ro-bind-try /lib64 /lib64 --ro-bind-try /bin /bin \
  --dev /dev --proc /proc --tmpfs /tmp --bind "$scratch" /review --ro-bind "$node_bin" /review/node \
  --clearenv --setenv PATH /usr/bin:/usr/sbin --setenv HOME /tmp --setenv MODE "$mode" \
  /usr/bin/bash -euc '
    /usr/sbin/ip link set lo up
    [ "$(/usr/sbin/ip -o link show | wc -l)" -eq 1 ]
    [ -z "$(/usr/sbin/ip route show default)" ]
    [ -z "$(/usr/sbin/ip -6 route show default)" ]
    /usr/bin/python3 -I -B /review/catalog_fixture.py --mode "$MODE" --serve-for-authorized-local-review &
    cd /review/app
    NODE_ENV=production HOSTNAME=127.0.0.1 PORT=18928 NEXT_TELEMETRY_DISABLED=1 \
      WORDPRESS_URL=http://127.0.0.1:18927 SITE_URL=https://127.0.0.1:18929 \
      /review/node server.js &
    exec /usr/bin/socat UNIX-LISTEN:/review/storefront.sock,mode=0600,fork TCP4:127.0.0.1:18928
  ' >"$scratch/preview.log" 2>&1 &
pid=$!
for _ in {1..30}; do
  [[ -S "$scratch/storefront.sock" ]] && break
  kill -0 "$pid" 2>/dev/null || { printf 'Isolated preview did not start.\n' >&2; exit 4; }
  sleep 1
done
[[ -S "$scratch/storefront.sock" ]]
printf 'Local human review: https://127.0.0.1:18929/product/space-0507?v=1651\n'
/usr/bin/python3 -I -B "$here/https_bridge.py" --socket "$scratch/storefront.sock" --cert "$cert" --key "$key"
