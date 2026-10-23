#!/usr/bin/env bash
# Remote half of deploy/setup-server.sh. Reads DB host, name, user, password, domain login, domain password, admin slug,
# SMTP host:port, SMTP user, SMTP password, monopay token, the storefront-public flag, Vchasno.Kasa token,
# Nova Poshta API key and the «Покупка частинами» store ID and sign key from stdin.
set -euo pipefail
read -r DB_HOST; read -r DB_NAME; read -r DB_USER; read -r DB_PASSWORD; read -r AUTH_USER || true; read -r AUTH_PASSWORD || true; read -r ADMIN_SLUG || true; read -r SMTP_SERVER || true; read -r SMTP_USER || true; read -r SMTP_PASSWORD || true; read -r MONOBANK_TOKEN || true; read -r STOREFRONT_PUBLIC || true; read -r VCHASNO_TOKEN || true; read -r NP_API_KEY || true; read -r PARTS_STORE || true; read -r PARTS_KEY || true
APP_ROOT="$1"; SITE_URL="$2"; WP_URL="$3"; CORE="$4"; PREFIX="$5"; PLUGINS="$6"
WP="$APP_ROOT/wp"
cd "$APP_ROOT"
install -d -m 750 "$WP" releases/next releases/wp
install -d -m 700 deploy-incoming deploy-state
install -d -m 750 shared
# Owner-only for operational data (deploy state); also fixes folders created earlier. Backups live in Google Drive only.
# shared/ stays 750: Apache reads wp.htpasswd (640) through the account group; its other files are 600.
chmod 700 deploy-incoming deploy-state
chmod 750 shared
chmod 750 releases releases/next releases/wp
find deploy-incoming -type f -exec chmod 600 {} +
find shared -type f ! -name wp.htpasswd -exec chmod 600 {} +
find deploy-state -maxdepth 1 -type f ! -name '*.sh' -exec chmod 600 {} +
find deploy-state -maxdepth 1 -type f -name '*.sh' -exec chmod 700 {} +
[[ -d launcher-backups ]] && chmod 700 launcher-backups

if [[ ! -f "$WP/wp-load.php" ]]; then
  wp core download --path="$WP" --version="$CORE" --skip-content
fi
install -d -m 755 "$WP/wp-content/themes" "$WP/wp-content/plugins" "$WP/wp-content/mu-plugins" "$WP/wp-content/uploads"

if [[ ! -f "$WP/wp-config.php" ]]; then
  printf '%s\n' "$DB_PASSWORD" | wp config create --path="$WP" --dbname="$DB_NAME" --dbuser="$DB_USER" \
    --dbhost="$DB_HOST" --dbprefix="$PREFIX" --dbcharset=utf8mb4 --prompt=dbpass --skip-check >/dev/null
  set_const() { wp config set --path="$WP" "$1" "$2" --type=constant ${3:+--raw} >/dev/null; }
  set_const WP_HOME "$WP_URL"
  set_const WP_SITEURL "$WP_URL"
  set_const WP_ENVIRONMENT_TYPE production
  set_const DISALLOW_FILE_EDIT true raw
  set_const WP_POST_REVISIONS 10 raw
  set_const WP_DEBUG false raw
  # Object cache: the account's Redis socket, own database index and prefix (maruderm uses 0).
  set_const WP_REDIS_CLIENT phpredis
  set_const WP_REDIS_SCHEME unix
  set_const WP_REDIS_PATH /home/citymody/.system/redis.sock
  set_const WP_REDIS_DATABASE 1 raw
  set_const WP_REDIS_PREFIX babykangaroo_prod:
  set_const WP_CACHE_KEY_SALT "babykangaroo_prod:$(openssl rand -hex 8)"
  echo "wp-config.php created"
fi
chmod 600 "$WP/wp-config.php"
[[ "$ADMIN_SLUG" =~ ^[a-z0-9-]{4,40}$ ]] || { echo "invalid admin slug" >&2; exit 1; }
# Private admin path (mu-plugin babykangaroo-backend-access); auth cookies must reach /<slug>/, not only /wp-admin.
wp config set --path="$WP" BK_ADMIN_SLUG "$ADMIN_SLUG" --type=constant >/dev/null
wp config set --path="$WP" ADMIN_COOKIE_PATH / --type=constant >/dev/null
# monopay token (mu-plugin babykangaroo-payments); the WooCommerce gateway setting overrides it when filled.
if [[ "$MONOBANK_TOKEN" =~ ^[A-Za-z0-9_-]{20,200}$ ]]; then
  wp config set --path="$WP" BK_MONOBANK_TOKEN "$MONOBANK_TOKEN" --type=constant >/dev/null
  echo "monopay: token set"
else
  wp config delete --path="$WP" BK_MONOBANK_TOKEN --type=constant >/dev/null 2>&1 || true
fi
# Cash-on-delivery receipts (mu-plugin babykangaroo-receipts); empty removes them from wp-config.
# «Покупка частинами monobank» keys (mu-plugin babykangaroo-payments) follow the same rule.
for pair in "BK_VCHASNO_KASA_TOKEN:$VCHASNO_TOKEN" "BK_NOVA_POSHTA_API_KEY:$NP_API_KEY" "BK_MONO_PARTS_STORE_ID:$PARTS_STORE" "BK_MONO_PARTS_SIGN_KEY:$PARTS_KEY"; do
  name="${pair%%:*}"; value="${pair#*:}"
  if [[ "$value" =~ ^[A-Za-z0-9_-]{8,200}$ ]]; then
    wp config set --path="$WP" "$name" "$value" --type=constant >/dev/null
    echo "$name set"
  else
    wp config delete --path="$WP" "$name" --type=constant >/dev/null 2>&1 || true
  fi
done
# Outgoing mail (mu-plugin babykangaroo-mail): the shop mailbox's SMTP when configured, otherwise the host's sendmail.
if [[ -n "$SMTP_PASSWORD" && -n "$SMTP_USER" && "$SMTP_SERVER" =~ ^[a-z0-9.-]+:[0-9]+$ ]]; then
  wp config set --path="$WP" BK_SMTP_HOST "${SMTP_SERVER%:*}" --type=constant >/dev/null
  wp config set --path="$WP" BK_SMTP_PORT "${SMTP_SERVER##*:}" --type=constant --raw >/dev/null
  wp config set --path="$WP" BK_SMTP_USER "$SMTP_USER" --type=constant >/dev/null
  wp config set --path="$WP" BK_SMTP_PASSWORD "$SMTP_PASSWORD" --type=constant >/dev/null
  echo "mail: SMTP $SMTP_SERVER as $SMTP_USER"
else
  for constant in BK_SMTP_HOST BK_SMTP_PORT BK_SMTP_USER BK_SMTP_PASSWORD; do
    wp config delete --path="$WP" "$constant" --type=constant >/dev/null 2>&1 || true
  done
  echo "mail: host sendmail"
fi

# Core and plugins on the versions of deploy/wordpress-versions.json (shared with update-wordpress.sh).
# shellcheck disable=SC1091
. "$APP_ROOT/deploy-state/wordpress-versions.sh"
install_wordpress_versions "$WP" "$CORE" "$PLUGINS"
# No automatic updates on production (owner decision 2026-10-16): core and plugins change only through
# deploy/update-wordpress.sh after a local test.
wp config set --path="$WP" AUTOMATIC_UPDATER_DISABLED true --type=constant --raw >/dev/null
wp config set --path="$WP" WP_AUTO_UPDATE_CORE false --type=constant --raw >/dev/null
# Redis Object Cache 3 stops the site when Redis is unreachable unless this is set (2.x fell back by default).
wp config set --path="$WP" WP_REDIS_GRACEFUL true --type=constant --raw >/dev/null
# Scheduled tasks run from the panel cron, not from visits: WordPress's own request to wp-cron.php got 401
# behind the site password, and events were ~47 h overdue (2026-10-17). Panel cron, every 5 minutes:
#   /usr/local/php83/bin/php /usr/local/bin/wp --path=<APP_ROOT>/wp cron event run --due-now --quiet
wp config set --path="$WP" DISABLE_WP_CRON true --type=constant --raw >/dev/null

# Storefront runtime settings; the preview secret is generated here and never leaves the server.
if [[ ! -f shared/next.env.production ]]; then
  umask 077
  printf 'WORDPRESS_URL=%s\nBABYKANGAROO_PREVIEW_SECRET=%s\n' "$WP_URL" "$(openssl rand -hex 32)" > shared/next.env.production
  echo "shared/next.env.production created"
fi
# The panel-managed Node.js process has no readable stdout, so the storefront appends WordPress failures here
# (one line each, rotated at 1 MB to storefront-errors.log.1). Set on every run so older env files get it too.
install -d -m 700 shared/logs
( umask 077  # the env file holds secrets; a subshell so later Apache files keep the normal umask
  grep -v '^STOREFRONT_ERROR_LOG=' shared/next.env.production > shared/next.env.production.tmp || true
  printf 'STOREFRONT_ERROR_LOG=%s\n' "$APP_ROOT/shared/logs/storefront-errors.log" >> shared/next.env.production.tmp )
mv -f shared/next.env.production.tmp shared/next.env.production

# Pre-launch password protection (owner request 2026-10-14). Checked by Apache before WordPress
# and by the storefront launcher before Next.js. The storefront sends the same credentials to
# WordPress server-to-server; no IP exceptions (the server IPs are shared with other customers).
if [[ -n "$AUTH_USER" && -n "$AUTH_PASSWORD" ]]; then
  umask 077
  printf '%s:%s\n' "$AUTH_USER" "$(printf '%s' "$AUTH_PASSWORD" | openssl passwd -apr1 -stdin)" > shared/wp.htpasswd
  # STOREFRONT_PUBLIC=1 opens the storefront and keeps the password on WordPress (owner request 2026-10-16).
  if [[ "$STOREFRONT_PUBLIC" == 1 ]]; then
    rm -f shared/storefront-auth.sha256
  else
    printf '%s' "$AUTH_USER:$AUTH_PASSWORD" | sha256sum | cut -d ' ' -f 1 > shared/storefront-auth.sha256
  fi
  grep -v '^WORDPRESS_BASIC_AUTH=' shared/next.env.production > shared/next.env.production.tmp || true
  printf 'WORDPRESS_BASIC_AUTH=%s\n' "$AUTH_USER:$AUTH_PASSWORD" >> shared/next.env.production.tmp
  mv -f shared/next.env.production.tmp shared/next.env.production
  chmod 640 shared/wp.htpasswd  # Apache reads it via the account group, like tunca.site
  umask 022
  AUTH_BLOCK="AuthType Basic
AuthName \"BabyKangaroo\"
AuthUserFile \"$APP_ROOT/shared/wp.htpasswd\"
Require valid-user"
  echo "password protection: on ($([[ "$STOREFRONT_PUBLIC" == 1 ]] && echo 'WordPress only; storefront public' || echo 'storefront and WordPress'))"
else
  rm -f shared/wp.htpasswd shared/storefront-auth.sha256
  grep -v '^WORDPRESS_BASIC_AUTH=' shared/next.env.production > shared/next.env.production.tmp || true
  mv -f shared/next.env.production.tmp shared/next.env.production
  AUTH_BLOCK=""
  echo "password protection: off"
fi
chmod 600 shared/next.env.production

# Managed Apache config (rewritten every run). Pretty permalinks and /graphql need the rewrite.
# The Authorization header is deliberately not passed to PHP: WordPress would treat the site
# password as an application-password login and reject REST requests.
{
  [[ -n "$AUTH_BLOCK" ]] && printf '%s\n' "$AUTH_BLOCK"
  cat <<HTACCESS
# BabyKangaroo backend routing: the admin lives at /$ADMIN_SLUG/; every other URL that is not an API,
# asset or cron request goes to the storefront (which shows its own 404 for /wp-admin etc.).
<IfModule mod_rewrite.c>
RewriteEngine On
RewriteBase /
# Always with a trailing slash: admin menu links are relative and would otherwise resolve to the site root.
RewriteRule ^$ADMIN_SLUG\$ $WP_URL/$ADMIN_SLUG/ [R=301,L]
RewriteRule ^$ADMIN_SLUG/\$ wp-admin/index.php [END,QSA]
RewriteRule ^$ADMIN_SLUG/login/?\$ wp-login.php [END,QSA]
RewriteRule ^$ADMIN_SLUG/(.+)\$ wp-admin/\$1 [END,QSA]
# Only the original request (REDIRECT_STATUS empty): WordPress's own rule rewrites /graphql to
# /index.php internally, and that second pass must not be redirected.
RewriteCond %{ENV:REDIRECT_STATUS} ^\$
RewriteCond %{REQUEST_URI} !^/wp-admin/(load-(scripts|styles)\.php|css/|js/|images/) [NC]
RewriteCond %{REQUEST_URI} !^/(wp-content|wp-includes)/ [NC]
RewriteCond %{REQUEST_URI} !^/(graphql|wp-cron\.php|wp-json/) [NC]
RewriteCond %{QUERY_STRING} !(^|&)(rest_route|graphql|wc-ajax)= [NC]
RewriteRule ^ $SITE_URL%{REQUEST_URI} [R=302,L]
</IfModule>
HTACCESS
  cat <<'HTACCESS'
# BEGIN WordPress
<IfModule mod_rewrite.c>
RewriteEngine On
RewriteBase /
RewriteRule ^index\.php$ - [L]
RewriteCond %{REQUEST_FILENAME} !-f
RewriteCond %{REQUEST_FILENAME} !-d
RewriteRule . /index.php [L]
</IfModule>
# END WordPress
<Files wp-config.php>
  Require all denied
</Files>
# WordPress loads our theme and mu-plugin PHP internally; refuse direct web requests to it,
# and to development/config files anywhere in our code (static assets and style.css stay public).
<If "%{REQUEST_URI} =~ m#^/wp-content/(themes/babykangaroo|mu-plugins|bk-current)/.*\.(php|phtml|phar)$#i">
  Require all denied
</If>
<If "%{REQUEST_URI} =~ m#^/wp-content/(themes/babykangaroo|mu-plugins|bk-current)/(.*/)?(\.[^/]*|[^/]*\.(json|lock|md|map|ya?ml|sh|py|example)|vite\.config\.js)$#i">
  Require all denied
</If>
HTACCESS
} > "$WP/.htaccess.new"
mv -f "$WP/.htaccess.new" "$WP/.htaccess"

# Managed uploads config (rewritten every run). Uploads are replaced rarely: 30 days in browsers,
# 1 more day stale while revalidating. Hotlink protection: other sites may not embed our images;
# requests without a Referer (direct opens, link-preview bots), the local admin (localhost) and image
# search engines still pass.
site_host="$(printf '%s' "${SITE_URL#*://}" | cut -d/ -f1 | sed 's/^www\.//; s/\./\\./g')"
wp_host="$(printf '%s' "${WP_URL#*://}" | cut -d/ -f1 | sed 's/\./\\./g')"
cat > "$WP/wp-content/uploads/.htaccess.new" <<HTACCESS
<IfModule mod_headers.c>
  <FilesMatch "\.(?i:jpe?g|png|gif|webp|avif|svg|ico|woff2?|pdf)\$">
    Header set Cache-Control "public, max-age=2592000, stale-while-revalidate=86400"
  </FilesMatch>
</IfModule>
<IfModule mod_rewrite.c>
RewriteEngine On
RewriteCond %{HTTP_REFERER} !^\$
RewriteCond %{HTTP_REFERER} !^https?://(www\.)?$site_host(/|:|\$) [NC]
RewriteCond %{HTTP_REFERER} !^https?://$wp_host(/|:|\$) [NC]
RewriteCond %{HTTP_REFERER} !^https?://(localhost|127\.0\.0\.1)(/|:|\$) [NC]
RewriteCond %{HTTP_REFERER} !^https?://([^/]+\.)?(google|bing|yandex|duckduckgo)\.[a-z.]+(/|\$) [NC]
RewriteRule \.(?i:jpe?g|png|gif|webp|avif)\$ - [F,L]
</IfModule>
<FilesMatch "\.(?i:php|phtml|phar)\$">
  Require all denied
</FilesMatch>
HTACCESS
mv -f "$WP/wp-content/uploads/.htaccess.new" "$WP/wp-content/uploads/.htaccess"
echo "setup complete: $APP_ROOT"
