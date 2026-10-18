<?php
/**
 * Plugin Name: BabyKangaroo Contact
 * Description: «Зв'яжіться з нами» for the headless storefront: signed REST endpoints for the contact form (per-reason validation, chunked attachments, honeypot, consent, rate limit per IP hash), private «Звернення» records with their files in wp-admin, and mail to the shop address from «Дані магазину» plus a confirmation to the customer.
 */
if (!defined('ABSPATH')) {
    exit;
}
foreach (['Reasons', 'Signature', 'RateLimiter', 'Storage', 'Requests', 'Mailer', 'AdminScreen', 'RestController'] as $class) {
    require_once __DIR__ . "/babykangaroo-contact/{$class}.php";
}
add_action('plugins_loaded', static function (): void {
    $storage = new \BabyKangaroo\Contact\Storage();
    $requests = new \BabyKangaroo\Contact\Requests($storage);
    $requests->register();
    $storage->register();
    (new \BabyKangaroo\Contact\RestController(
        new \BabyKangaroo\Contact\Reasons(),
        new \BabyKangaroo\Contact\Signature(),
        new \BabyKangaroo\Contact\RateLimiter(),
        $storage,
        $requests,
        new \BabyKangaroo\Contact\Mailer($storage),
    ))->register();
    if (is_admin()) {
        (new \BabyKangaroo\Contact\AdminScreen($requests, $storage))->register();
    }
});
