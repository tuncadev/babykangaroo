<?php
/**
 * Plugin Name: BabyKangaroo Business Details
 * Description: «Дані магазину»: one admin screen for the seller's details (ФОП, РНОКПП, address, contacts, working hours, returns, warranty, manufacturer). The storefront's legal documents, contacts, structured data and llms.txt read them from GET babykangaroo/v1/business.
 */
if (!defined('ABSPATH')) {
    exit;
}
foreach (['Details', 'AdminPage', 'RestController'] as $class) {
    require_once __DIR__ . "/babykangaroo-business/$class.php";
}
add_action('plugins_loaded', static function (): void {
    $details = new \BabyKangaroo\Business\Details();
    (new \BabyKangaroo\Business\RestController($details))->register();
    if (is_admin()) {
        (new \BabyKangaroo\Business\AdminPage($details))->register();
    }
});
