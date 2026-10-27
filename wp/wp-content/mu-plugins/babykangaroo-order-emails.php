<?php
/** Plugin Name: BabyKangaroo Order Emails
 * Description: Approved Ukrainian HTML customer notifications and expiring storefront order links.
 */
defined('ABSPATH') || exit;
add_action('plugins_loaded', static function (): void {
    if (!class_exists('WooCommerce')) { return; }
    foreach (['Access', 'Renderer', 'Module'] as $class) {
        require_once __DIR__ . "/babykangaroo-order-emails/{$class}.php";
    }
    (new \BabyKangaroo\OrderEmails\Module())->register();
}, 30);
