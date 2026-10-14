#!/usr/bin/env bash
# Remote half of deploy/setup-server.sh. Reads DB host, name, user, password from stdin.
set -euo pipefail
read -r DB_HOST; read -r DB_NAME; read -r DB_USER; read -r DB_PASSWORD
APP_ROOT="$1"; SITE_URL="$2"; WP_URL="$3"; CORE="$4"; PREFIX="$5"; PLUGINS="$6"
WP="$APP_ROOT/wp"
cd "$APP_ROOT"
install -d -m 750 "$WP" shared releases/next releases/wp deploy-incoming deploy-state backups/db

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

# Exact local plugin versions from wordpress.org. WP-CLI's installer needs an installed site,
# which only exists after the first data sync, so download the release zips directly.
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
for item in $PLUGINS; do
  name="${item%%:*}"; version="${item##*:}"
  dir="$WP/wp-content/plugins/$name"
  [[ "$(cat "$dir/.bk-version" 2>/dev/null)" == "$version" ]] && continue
  curl --fail --silent --show-error --location -o "$tmp/$name.zip" "https://downloads.wordpress.org/plugin/$name.$version.zip"
  rm -rf "$tmp/$name" && unzip -q "$tmp/$name.zip" -d "$tmp"
  printf '%s\n' "$version" > "$tmp/$name/.bk-version"
  rm -rf "$dir.old" && { [[ ! -d "$dir" ]] || mv "$dir" "$dir.old"; } && mv "$tmp/$name" "$dir" && rm -rf "$dir.old"
  echo "plugin $name $version installed"
done

# Storefront runtime settings; the preview secret is generated here and never leaves the server.
if [[ ! -f shared/next.env.production ]]; then
  umask 077
  printf 'WORDPRESS_URL=%s\nBABYKANGAROO_PREVIEW_SECRET=%s\n' "$WP_URL" "$(openssl rand -hex 32)" > shared/next.env.production
  echo "shared/next.env.production created"
fi

# Apache front controller: pretty permalinks and /graphql need WordPress rewrites.
if [[ ! -f "$WP/.htaccess" ]]; then
  cat > "$WP/.htaccess" <<'HTACCESS'
# BEGIN WordPress
<IfModule mod_rewrite.c>
RewriteEngine On
RewriteRule .* - [E=HTTP_AUTHORIZATION:%{HTTP:Authorization}]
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
HTACCESS
  echo ".htaccess created"
fi

# Uploads are replaced rarely: 30 days in browsers, 1 more day stale while revalidating.
if [[ ! -f "$WP/wp-content/uploads/.htaccess" ]]; then
  cat > "$WP/wp-content/uploads/.htaccess" <<'HTACCESS'
<IfModule mod_headers.c>
  <FilesMatch "\.(?i:jpe?g|png|gif|webp|avif|svg|ico|woff2?|pdf)$">
    Header set Cache-Control "public, max-age=2592000, stale-while-revalidate=86400"
  </FilesMatch>
</IfModule>
<FilesMatch "\.(?i:php|phtml|phar)$">
  Require all denied
</FilesMatch>
HTACCESS
fi
echo "setup complete: $APP_ROOT"
