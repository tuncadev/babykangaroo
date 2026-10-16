<?php
/**
 * Plugin Name: BabyKangaroo Insights
 * Description: Anonymous product popularity (views, direct visits, search, cart, checkout, paid), search statistics, live visitors and crawler/AI-bot visits; analytics and settings page with excluded IPs.
 */
if (!defined('ABSPATH')) {
    exit;
}
require_once __DIR__ . '/babykangaroo-insights/Schema.php';
require_once __DIR__ . '/babykangaroo-insights/Settings.php';
require_once __DIR__ . '/babykangaroo-insights/StatsRepository.php';
require_once __DIR__ . '/babykangaroo-insights/LiveVisitors.php';
require_once __DIR__ . '/babykangaroo-insights/BotStats.php';
require_once __DIR__ . '/babykangaroo-insights/RestController.php';
require_once __DIR__ . '/babykangaroo-insights/OrderTracking.php';
require_once __DIR__ . '/babykangaroo-insights/AdminPage.php';
add_action('plugins_loaded', static function (): void {
    \BabyKangaroo\Insights\Schema::install();
    $settings = new \BabyKangaroo\Insights\Settings();
    $stats = new \BabyKangaroo\Insights\StatsRepository();
    $live = new \BabyKangaroo\Insights\LiveVisitors();
    $bots = new \BabyKangaroo\Insights\BotStats();
    (new \BabyKangaroo\Insights\RestController($settings, $stats, $live, $bots))->register();
    if (class_exists('WooCommerce')) {
        (new \BabyKangaroo\Insights\OrderTracking($settings, $stats))->register();
    }
    if (is_admin()) {
        (new \BabyKangaroo\Insights\AdminPage($settings, $stats, $live, $bots))->register();
    }
});
