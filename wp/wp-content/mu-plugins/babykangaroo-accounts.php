<?php
/**
 * Plugin Name: BabyKangaroo Accounts
 * Description: Customer sign-in, registration, password reset and order history for the headless storefront (signed storefront-only REST endpoints with WordPress session tokens).
 */
if (!defined('ABSPATH')) {
    exit;
}
add_action('plugins_loaded', static function (): void {
    if (!class_exists('WooCommerce')) {
        return;
    }
    foreach (['RequestSignature', 'RateLimiter', 'Sessions', 'Customers', 'Orders', 'PasswordReset', 'RestController'] as $class) {
        require_once __DIR__ . "/babykangaroo-accounts/{$class}.php";
    }
    $sessions = new \BabyKangaroo\Accounts\Sessions();
    $customers = new \BabyKangaroo\Accounts\Customers();
    (new \BabyKangaroo\Accounts\RestController(
        new \BabyKangaroo\Accounts\RequestSignature(),
        new \BabyKangaroo\Accounts\RateLimiter(),
        $sessions,
        $customers,
        new \BabyKangaroo\Accounts\PasswordReset($sessions),
        new \BabyKangaroo\Accounts\Orders(),
    ))->register();
}, 20);
