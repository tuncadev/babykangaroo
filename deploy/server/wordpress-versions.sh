# shellcheck shell=bash
# Sourced by setup.sh and update-wordpress.sh on the server: puts WordPress core and the plugins on the exact
# versions of deploy/wordpress-versions.json, then runs the database updates. Plugins come from wordpress.org
# release zips and are swapped in whole (dir → dir.old → new), so a failed download leaves the old copy.
#
#   install_wordpress_versions <wp path> <core version> "<name:version> …"

wp_versions_cli() { wp --path="$WP_VERSIONS_PATH" --skip-themes "$@"; }

install_wordpress_versions() {
  local wp_path="$1" core="$2" plugins="$3" item name version dir tmp current
  WP_VERSIONS_PATH="$wp_path"
  tmp="$(mktemp -d)"
  if [[ ! -f "$wp_path/wp-load.php" ]]; then
    wp core download --path="$wp_path" --version="$core" --skip-content
  elif wp_versions_cli core is-installed 2>/dev/null; then
    current="$(wp_versions_cli core version)"
    if [[ "$current" != "$core" ]]; then
      # --force also allows going back to an older version (rollback).
      wp_versions_cli core update --version="$core" --force --skip-plugins
      echo "core $current → $core"
    fi
  fi
  for item in $plugins; do
    name="${item%%:*}"; version="${item##*:}"
    dir="$wp_path/wp-content/plugins/$name"
    [[ "$(cat "$dir/.bk-version" 2>/dev/null)" == "$version" ]] && continue
    curl --fail --silent --show-error --location -o "$tmp/$name.zip" "https://downloads.wordpress.org/plugin/$name.$version.zip"
    rm -rf "${tmp:?}/$name" && unzip -q "$tmp/$name.zip" -d "$tmp"
    printf '%s\n' "$version" > "$tmp/$name/.bk-version"
    rm -rf "$dir.old" && { [[ ! -d "$dir" ]] || mv "$dir" "$dir.old"; } && mv "$tmp/$name" "$dir" && rm -rf "$dir.old"
    echo "plugin $name $version installed"
  done
  rm -rf "$tmp"
  # Database updates after new code; harmless when nothing changed. Skipped until the site is installed.
  if wp_versions_cli core is-installed 2>/dev/null; then
    wp_versions_cli core update-db --quiet
    wp_versions_cli plugin is-active woocommerce 2>/dev/null && wp_versions_cli wc update >/dev/null 2>&1 || true
    [[ -f "$wp_path/wp-content/object-cache.php" ]] && wp_versions_cli redis update-dropin >/dev/null 2>&1 || true
    wp_versions_cli cache flush >/dev/null 2>&1 || true
  fi
}
