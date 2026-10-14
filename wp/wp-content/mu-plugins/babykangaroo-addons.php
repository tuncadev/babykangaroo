<?php
/**
 * Plugin Name: BabyKangaroo Product Add-ons
 * Description: Optional paid add-ons (pillow, LED, mattress, side guard…) chosen next to a variation; priced server-side.
 */
if (!defined('ABSPATH')) {
    exit;
}
require_once __DIR__ . '/babykangaroo-addons/AddonRepository.php';
require_once __DIR__ . '/babykangaroo-addons/CartIntegration.php';
require_once __DIR__ . '/babykangaroo-addons/AdminBox.php';
add_action('plugins_loaded', static function (): void {
    if (!class_exists('WooCommerce')) {
        return;
    }
    $repository = new \BabyKangaroo\Addons\AddonRepository();
    (new \BabyKangaroo\Addons\CartIntegration($repository))->register();
    if (is_admin()) {
        (new \BabyKangaroo\Addons\AdminBox($repository))->register();
    }
});
