#!/usr/bin/env bash
# BabyKangaroo server-side release manager (runs on the hosting account).
#
#   release.sh next|wp activate <sha>   unpack, verify, smoke-test, then atomically switch
#   release.sh next|wp rollback <sha>   switch back to the release that <sha> replaced
#   release.sh next|wp prune <sha>      keep the current and the previous release only
#
# Every check runs before the live symlink changes, so a failed deploy leaves the site untouched.
set -euo pipefail

readonly COMPONENT="${1:-}"
readonly ACTION="${2:-}"
readonly SHA="${3:-}"
readonly APP_ROOT="/home/citymody/babykangaroo.shop"
readonly WEB_ROOT="$APP_ROOT/www"
readonly WP_CONTENT="$APP_ROOT/wp/wp-content"
readonly SHARED_ROOT="$APP_ROOT/shared"
readonly INCOMING_ROOT="$APP_ROOT/deploy-incoming"
readonly STATE_ROOT="$APP_ROOT/deploy-state"
readonly RELEASES_ROOT="$APP_ROOT/releases/$COMPONENT"
readonly RELEASE_ROOT="$RELEASES_ROOT/$SHA"
readonly PREVIOUS_STATE="$STATE_ROOT/$COMPONENT-$SHA.previous"
readonly NODE="/usr/local/node26/bin/node"
readonly PHP="/usr/local/php83/bin/php"

fail() { echo "release: $*" >&2; exit 1; }

[[ "$COMPONENT" == next || "$COMPONENT" == wp ]] || fail "component must be next or wp"
[[ "$SHA" =~ ^[0-9a-f]{40}$ ]] || fail "invalid release SHA"

# The live pointer: www/current for Next.js, wp-content/bk-current for WordPress code.
live_link() {
  if [[ "$COMPONENT" == next ]]; then echo "$WEB_ROOT/current"; else echo "$WP_CONTENT/bk-current"; fi
}
relative_target() {
  if [[ "$COMPONENT" == next ]]; then echo "../releases/next/$1"; else echo "../../releases/wp/$1"; fi
}

switch_to() { # Atomic: rename a new symlink over the old one.
  local link target
  link="$(live_link)"
  target="$1"
  ln -sfn "$target" "$link.next"
  mv -Tf "$link.next" "$link"
}

unpack() {
  local archive="$INCOMING_ROOT/$COMPONENT-$SHA.tar.gz"
  install -d -m 750 "$RELEASES_ROOT"
  install -d -m 700 "$STATE_ROOT"
  if [[ ! -d "$RELEASE_ROOT" ]]; then
    [[ -f "$archive" && -f "$archive.sha256" ]] || fail "release archive missing"
    (cd "$INCOMING_ROOT" && sha256sum --check --quiet "$COMPONENT-$SHA.tar.gz.sha256") || fail "checksum mismatch"
    rm -rf -- "$RELEASE_ROOT.partial"
    mkdir -m 750 "$RELEASE_ROOT.partial"
    tar -xzf "$archive" -C "$RELEASE_ROOT.partial"
    mv -T "$RELEASE_ROOT.partial" "$RELEASE_ROOT"
  fi
  # Nothing but the site stays on the server (owner decision 2026-10-17): the archive is not needed once unpacked.
  rm -f -- "$archive" "$archive.sha256"
}

install_launcher() { # Managed Node.js runs `npm start` in www/; the launcher follows www/current.
  install -d -m 750 "$APP_ROOT/launcher-backups"
  if [[ ! -f "$WEB_ROOT/.babykangaroo-launcher" ]]; then
    for file in server.js package.json index.html; do
      [[ -f "$WEB_ROOT/$file" ]] && cp -p "$WEB_ROOT/$file" "$APP_ROOT/launcher-backups/$file.before-deploy"
    done
    touch "$WEB_ROOT/.babykangaroo-launcher"
  fi
  # Canonical host: a request for www.<apex> is redirected to the canonical origin (SITE_URL, as in
  # next/lib/site.ts) before anything else, so /_next, /media and /api are covered too: 301 for GET/HEAD,
  # 308 otherwise so a request body survives. The apex, 127.0.0.1 (smoke test) and other hosts pass through.
  # Password gate: while shared/storefront-auth.sha256 exists, every request (except payment-provider
  # callbacks, which WordPress verifies by signature) needs HTTP Basic
  # credentials, checked here before Next.js handles it. Delete the file to open the site.
  cat > "$WEB_ROOT/server.js.new" <<'JS'
const crypto = require("node:crypto");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");

const releaseRoot = fs.realpathSync(path.join(__dirname, "current"));
let expected = null;
try {
  expected = Buffer.from(fs.readFileSync(path.join(__dirname, "..", "shared", "storefront-auth.sha256"), "utf8").trim(), "hex");
} catch {}
const gated = Boolean(expected && expected.length === 32);

// Read per request: Next.js loads .env.production (SITE_URL) only after this file starts it.
function canonicalOrigin() {
  try {
    const url = new URL(process.env.SITE_URL || "https://babykangaroo.shop");
    return url.hostname.startsWith("www.") ? null : url.origin;
  } catch {
    return null;
  }
}

function redirectToCanonical(request, response) {
  const origin = canonicalOrigin();
  if (!origin) return false;
  const host = String(request.headers.host || "").trim().toLowerCase().replace(/:\d+$/, "").replace(/\.$/, "");
  if (host !== "www." + new URL(origin).hostname) return false;
  const target = (request.url || "/").startsWith("/") ? request.url : "/";
  const keepsMethod = request.method !== "GET" && request.method !== "HEAD";
  response.writeHead(keepsMethod ? 308 : 301, {
    Location: origin + target,
    "Content-Type": "text/plain; charset=utf-8",
    "Cache-Control": "public, max-age=86400",
  });
  response.end("Moved");
  return true;
}

function allowed(request) {
  if (!gated) return true;
  // Payment providers cannot log in; their callbacks are signature-checked by WordPress.
  if (request.method === "POST" && /^\/api\/payments\/[a-z]{2,20}\/callback(\?|$)/.test(request.url || "")) return true;
  const header = request.headers.authorization || "";
  const given = crypto.createHash("sha256")
    .update(header.startsWith("Basic ") ? Buffer.from(header.slice(6), "base64").toString("utf8") : "")
    .digest();
  return crypto.timingSafeEqual(given, expected);
}

const createServer = http.createServer;
http.createServer = function launcherCreateServer(...args) {
  const index = args.findIndex((arg) => typeof arg === "function");
  if (index >= 0) {
    const next = args[index];
    args[index] = (request, response) => {
      if (redirectToCanonical(request, response)) return;
      if (allowed(request)) return next(request, response);
      response.writeHead(401, {
        "WWW-Authenticate": 'Basic realm="BabyKangaroo", charset="UTF-8"',
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-store",
      });
      response.end("Authentication required");
    };
  }
  return createServer.apply(this, args);
};

process.chdir(releaseRoot);
require(path.join(releaseRoot, "server.js"));
JS
  cat > "$WEB_ROOT/package.json.new" <<'JSON'
{
  "name": "babykangaroo-production-launcher",
  "private": true,
  "scripts": {
    "start": "node --max-old-space-size=768 server.js"
  }
}
JSON
  local file
  for file in server.js package.json; do
    if cmp -s "$WEB_ROOT/$file.new" "$WEB_ROOT/$file"; then
      rm -f "$WEB_ROOT/$file.new"
    else
      mv -f "$WEB_ROOT/$file.new" "$WEB_ROOT/$file"
      echo "launcher $file updated (takes effect after the Node.js restart)"
    fi
  done
}

# The shared host SIGKILLs the test server now and then (one LVE limit for the live store and the other sites on
# the account). A kill gets a fresh test server with a smaller heap; regenerated pages stay on disk in the release,
# so each attempt continues where the last stopped. Any other failure ends the release before the switch.
readonly SMOKE_ATTEMPTS=3
readonly SMOKE_HEAP_MB=384

start_smoke_server() {
  SMOKE_PORT=$(( 40000 + RANDOM % 9000 ))
  echo "--- attempt $1 on port $SMOKE_PORT, $(date '+%F %T')" >>"$SMOKE_LOG"
  (cd "$RELEASE_ROOT" && PORT="$SMOKE_PORT" HOSTNAME=127.0.0.1 NODE_ENV=production \
    exec "$NODE" --max-old-space-size="$SMOKE_HEAP_MB" server.js) >>"$SMOKE_LOG" 2>&1 &
  SMOKE_PID=$!
}

smoke_server_alive() { # False only when the host killed it; a release that exits by itself fails here.
  local code=0
  kill -0 "$SMOKE_PID" 2>/dev/null && return 0
  wait "$SMOKE_PID" || code=$?
  echo "--- test server ended with status $code" >>"$SMOKE_LOG"
  (( code > 128 )) || fail "new release exited with status $code (see next-$SHA.smoke.log)"
  return 1
}

expire_build_pages() { # Marks every page stale through the signed revalidate route (next/app/api/revalidate).
  # Node signs the request so the preview secret never appears in a command line. A failure is only reported:
  # the page loop below then fails if the build pages are not regenerated.
  "$NODE" -e '
const [port, envFile] = process.argv.slice(1);
const crypto = require("node:crypto"), fs = require("node:fs"), http = require("node:http");
const secret = ((fs.readFileSync(envFile, "utf8").match(/^BABYKANGAROO_PREVIEW_SECRET=(.*)$/m) || [])[1] || "").trim();
if (!secret) { console.log("revalidate: no preview secret"); process.exit(0); }
const body = JSON.stringify({ all: true }), time = String(Math.floor(Date.now() / 1000));
const signature = crypto.createHmac("sha256", secret).update(time + "." + body).digest("hex");
const request = http.request({ host: "127.0.0.1", port, path: "/api/revalidate", method: "POST", timeout: 15000, headers: {
  "Content-Type": "application/json", "Content-Length": Buffer.byteLength(body), "X-BabyKangaroo-Time": time, "X-BabyKangaroo-Signature": signature,
} }, (response) => { console.log("revalidate: status " + response.statusCode); response.resume(); });
request.on("timeout", () => request.destroy(new Error("timeout")));
request.on("error", (error) => console.log("revalidate: " + error.message));
request.end(body);' "$1" "$SHARED_ROOT/next.env.production" || true
}

smoke_attempt() { # Returns 1 when the host killed the test server; real failures exit through fail.
  local port="$SMOKE_PORT" body="$SMOKE_BODY" status path tries
  for _ in $(seq 1 60); do
    curl --silent --max-time 2 --output /dev/null "http://127.0.0.1:$port/robots.txt" && break
    smoke_server_alive || return 1
    sleep 1
  done
  for path in / /catalog /cart; do
    status="$(curl --silent --max-time 60 --output "$body" --write-out '%{http_code}' "http://127.0.0.1:$port$path" || true)"
    if [[ "$status" != 200 ]]; then
      sleep 1
      smoke_server_alive || return 1
      fail "smoke test $path returned $status"
    fi
    if grep -q -i -E 'Application error: a server-side exception|Internal Server Error' "$body"; then
      fail "smoke test $path rendered an error page"
    fi
  done
  # Static pages (ISR) are built without data (next/lib/build-phase.ts) and marked bk-build. Request each one
  # until the release has regenerated it from production WordPress, so no visitor ever gets a build shell.
  # A build page would count as fresh for its revalidate period (10 minutes, next/app/layout.tsx), so all pages
  # are expired first. One page at a time with a pause between pages keeps the test server's memory low.
  expire_build_pages "$port"
  for path in / /catalog /cart /about /contacts /faq /delivery-and-returns /payment-info /campaigns /campaigns/collection /campaigns/room; do
    for tries in $(seq 1 60); do
      smoke_server_alive || return 1
      # A failed request (status 000) is retried instead of ending the script under set -e.
      status="$(curl --silent --max-time 60 --output "$body" --write-out '%{http_code}' "http://127.0.0.1:$port$path" || true)"
      [[ "$status" == 200 ]] && ! grep -q 'name="bk-build"' "$body" && break
      (( tries == 60 )) && fail "static page $path was not regenerated from production (status $status)"
      sleep 3
    done
    sleep 2
  done
}

smoke_test_next() { # Start the new release on a private port and render real pages before switching.
  local attempt
  SMOKE_LOG="$STATE_ROOT/next-$SHA.smoke.log"
  : >"$SMOKE_LOG"
  SMOKE_BODY="$(mktemp)"
  SMOKE_PID=""
  # EXIT (not RETURN) so the test server also stops when a check fails; SMOKE_PID is read when the trap runs.
  trap '[[ -n "$SMOKE_PID" ]] && kill "$SMOKE_PID" 2>/dev/null; rm -f "$SMOKE_BODY"' EXIT
  for attempt in $(seq 1 "$SMOKE_ATTEMPTS"); do
    start_smoke_server "$attempt"
    if smoke_attempt; then
      kill "$SMOKE_PID" 2>/dev/null || true
      return 0
    fi
    echo "release: the host killed the test server (attempt $attempt of $SMOKE_ATTEMPTS); the live site is unchanged" >&2
    sleep 15
  done
  fail "the host killed the test server $SMOKE_ATTEMPTS times; the live site is unchanged, re-run activate later"
}

verify_wp() { # Syntax-check every PHP file and require the built asset manifest.
  local file
  [[ -f "$RELEASE_ROOT/themes/babykangaroo/dist/manifest.json" ]] || fail "theme build manifest missing"
  # No process substitution: the hosting shell has no /dev/fd.
  find "$RELEASE_ROOT" -name '*.php' -print0 | xargs -0 -r -n 1 "$PHP" -l >/dev/null || fail "PHP syntax error in the release"
}

ensure_wp_links() { # Permanent links into bk-current, so one rename switches theme and mu-plugins together.
  local entry name
  [[ -d "$WP_CONTENT/themes" && -d "$WP_CONTENT/mu-plugins" ]] || fail "WordPress is not installed at $WP_CONTENT"
  [[ -L "$WP_CONTENT/themes/babykangaroo" ]] || [[ ! -e "$WP_CONTENT/themes/babykangaroo" ]] || fail "themes/babykangaroo exists and is not a deploy link"
  ln -sfn ../bk-current/themes/babykangaroo "$WP_CONTENT/themes/babykangaroo"
  for entry in "$RELEASE_ROOT"/mu-plugins/*; do
    name="${entry##*/}"
    [[ -L "$WP_CONTENT/mu-plugins/$name" ]] || [[ ! -e "$WP_CONTENT/mu-plugins/$name" ]] || fail "mu-plugins/$name exists and is not a deploy link"
    # A link created before the switch dangles harmlessly; WordPress skips unreadable mu-plugins.
    ln -sfn "../bk-current/mu-plugins/$name" "$WP_CONTENT/mu-plugins/$name"
  done
}

activate() {
  local link previous=""
  unpack
  if [[ "$COMPONENT" == next ]]; then
    [[ -f "$RELEASE_ROOT/server.js" && -d "$RELEASE_ROOT/.next/static" ]] || fail "incomplete Next.js release"
    [[ -f "$SHARED_ROOT/next.env.production" ]] || fail "shared/next.env.production missing"
    ln -sfn ../../../shared/next.env.production "$RELEASE_ROOT/.env.production"
    smoke_test_next
    install_launcher
  else
    verify_wp
    ensure_wp_links
  fi
  link="$(live_link)"
  [[ -L "$link" ]] && previous="$(readlink "$link")"
  printf '%s\n' "$previous" > "$PREVIOUS_STATE"
  switch_to "$(relative_target "$SHA")"
  echo "activated $COMPONENT $SHA (previous: ${previous:-none})"
}

rollback() {
  local previous
  [[ -f "$PREVIOUS_STATE" ]] || fail "no rollback state for $SHA"
  previous="$(cat "$PREVIOUS_STATE")"
  [[ -n "$previous" ]] || fail "$SHA was the first release; nothing to roll back to"
  [[ -d "$(dirname "$(live_link)")/$previous" ]] || fail "previous release directory is missing"
  switch_to "$previous"
  echo "rolled back $COMPONENT to $previous"
}

prune() {
  local current previous name list
  local -A keep=()
  current="$(readlink "$(live_link)")"
  [[ "${current##*/}" == "$SHA" ]] || fail "$SHA is not the live release; refusing to prune"
  keep["$SHA"]=1
  if [[ -f "$PREVIOUS_STATE" ]]; then
    previous="$(cat "$PREVIOUS_STATE")"
    [[ -n "$previous" ]] && keep["${previous##*/}"]=1
  fi
  list="$(mktemp)"
  find "$RELEASES_ROOT" -mindepth 1 -maxdepth 1 -type d -printf '%T@ %f\n' | sort -nr | cut -d ' ' -f 2- > "$list"
  # Only the live release and the one it replaced (instant rollback) stay (owner decision 2026-10-17).
  while IFS= read -r name; do
    [[ "$name" =~ ^[0-9a-f]{40}$ ]] || continue
    if (( ${#keep[@]} < 2 )); then keep["$name"]=1; fi
    [[ -n "${keep[$name]:-}" ]] && continue
    rm -r -- "${RELEASES_ROOT:?}/$name"
    rm -f -- "$STATE_ROOT/$COMPONENT-$name.previous" "$STATE_ROOT/$COMPONENT-$name.smoke.log"
    rm -f -- "$INCOMING_ROOT/$COMPONENT-$name.tar.gz" "$INCOMING_ROOT/$COMPONENT-$name.tar.gz.sha256"
  done < "$list"
  rm -f "$list"
}

case "$ACTION" in
  activate) activate ;;
  rollback) rollback ;;
  prune) prune ;;
  launcher) [[ "$COMPONENT" == next ]] || fail "launcher applies to next"; install_launcher ;;
  *) fail "usage: release.sh next|wp activate|rollback|prune|launcher <sha>" ;;
esac
