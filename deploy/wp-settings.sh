#!/usr/bin/env bash
# Shop settings after go-live (owner decision 2026-10-16): change and test a setting in local wp-admin, then copy
# exactly those options to production with a confirmed plan. Never a database sync.
#
#   deploy/wp-settings.sh plan <option> [<option>…]     compare local and production, write a plan and its code
#   deploy/wp-settings.sh apply <plan dir> <code>        dry run, apply on production, receipt, read-back
#   deploy/wp-settings.sh rollback <plan dir>            restore production's values from the receipt
#
# Plans live in .agents/data-changes/settings-<time>/ (local, not tracked). Options that look like secrets
# (keys, tokens, passwords, payment gateway settings) are refused: those belong in wp/.env and setup-server.sh.
set -euo pipefail

readonly HOST=babykangaroo
readonly APP_ROOT=/home/citymody/babykangaroo.shop
readonly ROOT="$(cd "$(dirname "$0")/.." && pwd)"
readonly HELPER=deploy/server/wp-options.php
readonly SECRETS='(key|secret|token|pass|auth|salt|api|woocommerce_.*(gateway|payment|hutko|monobank|bacs|cod).*_settings|^woocommerce_[a-z0-9]+_settings$)'
cd "$ROOT"

remote() { # uploads the helper (and any given files) to a per-run folder outside the docroot
  local run="$APP_ROOT/deploy-state/run-settings"
  ssh "$HOST" "install -d -m 700 $run"
  scp -q "$HELPER" "$@" "$HOST:$run/"
}

case "${1:-}" in
  plan)
    shift; [[ $# -gt 0 ]] || { echo "Name the options to copy." >&2; exit 2; }
    for name in "$@"; do
      [[ "$name" =~ ^[A-Za-z0-9_.:-]{1,190}$ ]] || { echo "Invalid option name: $name" >&2; exit 2; }
      if [[ "${name,,}" =~ $SECRETS ]]; then echo "Refused (secret or payment setting): $name" >&2; exit 2; fi
    done
    dir=".agents/data-changes/settings-$(date -u +%Y%m%dT%H%M%SZ)"; install -d "$dir"
    wp --path=wp eval-file "$HELPER" get "$@" > "$dir/local.json"
    remote
    ssh "$HOST" "cd $APP_ROOT/wp && wp eval-file $APP_ROOT/deploy-state/run-settings/wp-options.php get $(printf '%q ' "$@")" > "$dir/production.json"
    ssh "$HOST" "rm -rf $APP_ROOT/deploy-state/run-settings"
    python3 - "$dir" <<'PY'
import hashlib, json, sys
d = sys.argv[1]
local, prod = json.load(open(f"{d}/local.json")), json.load(open(f"{d}/production.json"))
items = [{"option": n, "before": prod.get(n), "after": local.get(n)} for n in local if json.dumps(local.get(n), sort_keys=True) != json.dumps(prod.get(n), sort_keys=True)]
code = hashlib.sha256(json.dumps(items, sort_keys=True, ensure_ascii=False).encode()).hexdigest()[:6]
json.dump({"code": code, "items": items}, open(f"{d}/plan.json", "w"), ensure_ascii=False, indent=2)
lines = [f"# Settings: local → production", "", f"Confirmation code: **{code}** · {len(items)} option(s) differ", ""]
for item in items:
    lines += [f"## {item['option']}", "", f"- production now: `{json.dumps(item['before'], ensure_ascii=False)[:400]}`", f"- will become (local): `{json.dumps(item['after'], ensure_ascii=False)[:400]}`", ""]
open(f"{d}/REPORT.md", "w").write("\n".join(lines))
print(f"{len(items)} option(s) differ; code {code}; plan in {d}")
PY
    ;;
  apply)
    dir="${2:?plan dir}"; code="${3:?confirmation code}"
    python3 -c 'import json,sys; p=json.load(open(sys.argv[1]+"/plan.json")); sys.exit(0 if p["code"]==sys.argv[2] else 1)' "$dir" "$code" || { echo "Code does not match the plan." >&2; exit 1; }
    run="$APP_ROOT/deploy-state/run-settings"
    remote "$dir/plan.json"
    ssh "$HOST" "cd $APP_ROOT/wp && wp eval-file $run/wp-options.php apply $run/plan.json $run/receipt.json dry-run"
    ssh "$HOST" "cd $APP_ROOT/wp && wp eval-file $run/wp-options.php apply $run/plan.json $run/receipt.json"
    scp -q "$HOST:$run/receipt.json" "$dir/receipt.json"
    names="$(python3 -c 'import json,sys; print(" ".join(i["option"] for i in json.load(open(sys.argv[1]+"/plan.json"))["items"]))' "$dir")"
    ssh "$HOST" "cd $APP_ROOT/wp && wp eval-file $run/wp-options.php get $names" > "$dir/readback.json"
    ssh "$HOST" "rm -rf $run"
    python3 -c 'import json,sys; p=json.load(open(sys.argv[1]+"/plan.json"))["items"]; r=json.load(open(sys.argv[1]+"/readback.json")); bad=[i["option"] for i in p if json.dumps(r.get(i["option"]),sort_keys=True)!=json.dumps(i["after"],sort_keys=True)]; print("read-back: all options match the plan" if not bad else "read-back MISMATCH: "+", ".join(bad)); sys.exit(1 if bad else 0)' "$dir"
    ;;
  rollback)
    dir="${2:?plan dir}"; run="$APP_ROOT/deploy-state/run-settings"
    python3 -c 'import json,sys; r=json.load(open(sys.argv[1]+"/receipt.json"))["items"]; json.dump({"items":[{"option":i["option"],"before":i["after"],"after":i["before"]} for i in r]}, open(sys.argv[1]+"/rollback.json","w"), ensure_ascii=False)' "$dir"
    remote "$dir/rollback.json"
    ssh "$HOST" "cd $APP_ROOT/wp && wp eval-file $run/wp-options.php apply $run/rollback.json $run/rollback-receipt.json && rm -rf $run"
    ;;
  *)
    sed -n '2,10p' "$0" >&2
    exit 2
    ;;
esac
