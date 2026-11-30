<?php
/**
 * Plugin Name: BabyKangaroo Packaging
 * Description: The manufacturer's shipping boxes (місця: weight and size) for products, variations and add-ons; keeps WooCommerce weight and size in step, fills the Nova Poshta waybill form with one place per box and describes the cart's parcel for choosing a branch.
 *
 * Owner request 2026-10-18: packaging is data, not product text, so waybills and the delivery choice can be
 * computed. Box lists are edited on the product screen («Пакування»); see PackagingRepository for storage.
 */
if (!defined('ABSPATH')) {
    exit;
}
require_once __DIR__ . '/babykangaroo-nova-poshta/BranchEligibility.php';
require_once __DIR__ . '/babykangaroo-packaging/Boxes.php';
require_once __DIR__ . '/babykangaroo-packaging/PackagingRepository.php';
require_once __DIR__ . '/babykangaroo-packaging/WooSync.php';
require_once __DIR__ . '/babykangaroo-packaging/OrderPackaging.php';
require_once __DIR__ . '/babykangaroo-packaging/TtnForm.php';
require_once __DIR__ . '/babykangaroo-packaging/CartParcel.php';
require_once __DIR__ . '/babykangaroo-packaging/AdminEditor.php';
add_action('plugins_loaded', static function (): void {
    if (!class_exists('WooCommerce')) {
        return;
    }
    $addons = class_exists(\BabyKangaroo\Addons\AddonRepository::class) ? new \BabyKangaroo\Addons\AddonRepository() : null;
    $repository = new \BabyKangaroo\Packaging\PackagingRepository($addons);
    $sync = new \BabyKangaroo\Packaging\WooSync($repository);
    $orders = new \BabyKangaroo\Packaging\OrderPackaging($repository);
    $orders->register();
    (new \BabyKangaroo\Packaging\TtnForm($orders))->register();
    (new \BabyKangaroo\Packaging\CartParcel($repository))->register();
    if (is_admin()) {
        (new \BabyKangaroo\Packaging\AdminEditor($repository, $sync, $addons))->register();
    }
});
