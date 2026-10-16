#!/usr/bin/env bash
# Tell IndexNow search engines (Bing, Seznam, Naver, Yep…; Bing feeds ChatGPT search and Copilot) about changed pages.
#
#   scripts/seo/indexnow.sh all              submit every URL of the live sitemap (after go-live, after big releases)
#   scripts/seo/indexnow.sh <url|path>...    submit specific pages, e.g. products changed by a price update
#
# Refuses while storefront indexing is off (robots.txt then has no Sitemap line). The key is public by design
# (next/lib/site.ts, served at /indexnow-key.txt).
set -euo pipefail

readonly SITE="${SITE_URL:-https://babykangaroo.shop}"
readonly HOST="${SITE#https://}"

[ $# -gt 0 ] || { sed -n '2,8p' "$0"; exit 2; }
curl -fsS "$SITE/robots.txt" | grep -qi '^Sitemap:' || { echo "Indexing is off on $SITE (no Sitemap in robots.txt); nothing submitted." >&2; exit 1; }
key="$(curl -fsS "$SITE/indexnow-key.txt")"

if [ "$1" = all ]; then
  urls="$(curl -fsS "$SITE/sitemap.xml" | grep -o '<loc>[^<]*</loc>' | sed 's/<\/\?loc>//g')"
else
  urls="$(for item in "$@"; do case "$item" in http*) echo "$item" ;; *) echo "$SITE/${item#/}" ;; esac; done)"
fi

payload="$(URLS="$urls" python3 -c '
import json, os, sys
urls = [line for line in os.environ["URLS"].splitlines() if line.strip()]
print(json.dumps({"host": sys.argv[1], "key": sys.argv[2], "keyLocation": sys.argv[3], "urlList": urls[:10000]}))
' "$HOST" "$key" "$SITE/indexnow-key.txt")"
count="$(printf '%s\n' "$urls" | grep -c .)"
status="$(curl -sS -o /dev/null -w '%{http_code}' -X POST https://api.indexnow.org/indexnow -H 'Content-Type: application/json; charset=utf-8' --data "$payload")"
echo "IndexNow: $count URL(s) submitted, HTTP $status (200/202 = accepted)."
[ "$status" = 200 ] || [ "$status" = 202 ]
