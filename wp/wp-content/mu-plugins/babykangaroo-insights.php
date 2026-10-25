<?php
/**
 * Plugin Name: BabyKangaroo Insights
 * Description: Product Analytics without visitor data: traffic sources (search, social, AI assistants, campaigns) with orders by source, verified search-engine and AI-bot visits, blocked secret probes, product popularity, on-site search and live visitors. Separate screens with date-range filters and CSV export.
 */
if (!defined('ABSPATH')) {
    exit;
}
foreach (['Schema', 'Settings', 'Sources', 'Filters', 'StatsRepository', 'TrafficRepository', 'ProbeRepository', 'LiveVisitors', 'OrderAttribution', 'RestController', 'OrderTracking', 'IgLinks'] as $class) {
    require_once __DIR__ . "/babykangaroo-insights/$class.php";
}
add_action('plugins_loaded', static function (): void {
    \BabyKangaroo\Insights\Schema::install();
    $settings = new \BabyKangaroo\Insights\Settings();
    $stats = new \BabyKangaroo\Insights\StatsRepository();
    $live = new \BabyKangaroo\Insights\LiveVisitors();
    $traffic = new \BabyKangaroo\Insights\TrafficRepository();
    $probes = new \BabyKangaroo\Insights\ProbeRepository();
    $orders = new \BabyKangaroo\Insights\OrderAttribution();
    $ig = new \BabyKangaroo\Insights\IgLinks();
    $ig->register();
    (new \BabyKangaroo\Insights\RestController($settings, $stats, $live, $traffic, $probes))->register();
    if (class_exists('WooCommerce')) {
        (new \BabyKangaroo\Insights\OrderTracking($settings, $stats))->register();
        $orders->register();
    }
    // Daily clean-up of traffic older than the retention settings.
    add_action('bk_insights_prune', static function () use ($settings, $traffic, $probes): void {
        $keep = $settings->get();
        $traffic->prune($keep['traffic_months']);
        $probes->prune($keep['probe_days']);
    });
    if (!wp_next_scheduled('bk_insights_prune')) {
        wp_schedule_event(time() + HOUR_IN_SECONDS, 'daily', 'bk_insights_prune');
    }
    if (is_admin()) {
        foreach (['Page', 'Ui', 'Services', 'DashboardPage', 'SourcesPage', 'AiPage', 'PagesPage', 'OrdersPage', 'ProductsPage', 'SecurityPage', 'LinksPage', 'PostsPage', 'IgPage', 'SettingsPage', 'Menu'] as $class) {
            require_once __DIR__ . "/babykangaroo-insights/Admin/$class.php";
        }
        (new \BabyKangaroo\Insights\Admin\Menu(new \BabyKangaroo\Insights\Admin\Services($settings, $stats, $live, $traffic, $probes, $orders, $ig)))->register();
    }
});
