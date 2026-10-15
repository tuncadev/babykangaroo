<?php
/**
 * Plugin Name: BabyKangaroo Backend Access
 * Description: Serves the admin under a private slug (BK_ADMIN_SLUG in wp-config) instead of /wp-admin and /wp-login.php.
 *
 * Routing lives in the managed wp/.htaccess (deploy/server/setup.sh): /<slug>/ → wp-admin, /<slug>/login →
 * wp-login.php, and every other non-API URL redirects to the storefront. This plugin makes WordPress
 * generate the private URLs (links, redirects, password-reset emails). Inactive without BK_ADMIN_SLUG,
 * so local development keeps /wp-admin.
 */
if (!defined('ABSPATH')) {
    exit;
}
if (!defined('BK_ADMIN_SLUG') || !preg_match('/^[a-z0-9-]{4,40}$/', BK_ADMIN_SLUG)) {
    return;
}

$bkPrivateUrl = static function ($url) {
    if (!is_string($url) || $url === '') {
        return $url;
    }
    // WordPress resolves relative redirects ("wp-login.php?checkemail=confirm") against the current
    // directory, which under the private path is /<slug>/; drop that prefix so the slug is not doubled.
    $slug = preg_quote(BK_ADMIN_SLUG, '#');
    $url = preg_replace(["#(?:/$slug)?/wp-login\.php#", "#(?:/$slug)?/wp-admin/#"], ['/' . BK_ADMIN_SLUG . '/login', '/' . BK_ADMIN_SLUG . '/'], $url);
    // Bare /wp-admin (no trailing slash), e.g. in redirect_to parameters.
    return preg_replace("#(?:/$slug)?/wp-admin(?=\$|[?\#])#", '/' . BK_ADMIN_SLUG . '/', $url);
};
foreach (['site_url', 'network_site_url', 'admin_url', 'network_admin_url', 'login_url', 'logout_url',
          'lostpassword_url', 'register_url', 'wp_redirect'] as $bkFilter) {
    add_filter($bkFilter, $bkPrivateUrl, 999);
}
