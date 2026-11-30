<?php
/**
 * Plugin Name: BabyKangaroo Nova Poshta
 * Description: Nova Poshta city, branch and parcel-locker search for the headless storefront, the chosen branch on Store API orders, the door-delivery fee, and the «В дорозі» status with its email when a waybill is created.
 *
 * Same setup as maruderm: the "WC Ukr Shipping" plugin (kirillbdev) keeps the Nova Poshta directory in its own
 * tables and provides the nova_poshta_shipping method; this plugin only exposes that directory to the storefront
 * and stores the customer's choice on the order in WC Ukr Shipping's own meta (wcus_*), so its order tools work.
 */
if (!defined('ABSPATH')) {
    exit;
}
add_action('plugins_loaded', static function (): void {
    if (!class_exists('WooCommerce') || !class_exists(\kirillbdev\WCUkrShipping\DB\Repositories\CityRepository::class)) {
        return;
    }
    require_once __DIR__ . '/babykangaroo-nova-poshta/BranchEligibility.php';
    require_once __DIR__ . '/babykangaroo-nova-poshta/Directory.php';
    require_once __DIR__ . '/babykangaroo-nova-poshta/OrderDelivery.php';
    require_once __DIR__ . '/babykangaroo-nova-poshta/RestController.php';
    require_once __DIR__ . '/babykangaroo-nova-poshta/Shipment.php';
    require_once __DIR__ . '/babykangaroo-nova-poshta/CourierFee.php';
    (new \BabyKangaroo\NovaPoshta\Shipment())->register();
    $directory = new \BabyKangaroo\NovaPoshta\Directory();
    $courierFee = new \BabyKangaroo\NovaPoshta\CourierFee();
    $courierFee->register();
    (new \BabyKangaroo\NovaPoshta\OrderDelivery($directory, $courierFee))->register();
    (new \BabyKangaroo\NovaPoshta\RestController($directory))->register();
}, 20);
