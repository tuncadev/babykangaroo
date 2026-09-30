<?php
/** WP-CLI: wp --path=wp --skip-themes eval-file scripts/viorina-import/run.php */
if (!defined('WP_CLI') || !WP_CLI) {
    exit;
}
if (!class_exists('WC_Product')) {
    WP_CLI::error('WooCommerce must be active.');
}
$policy = 'documented-retail-and-wholesale';
$root = dirname(__DIR__, 2);
$artifacts = $root . '/.agents/artifacts/viorina-import';
$plan = json_decode(file_get_contents($artifacts . '/plan.json'), true, 512, JSON_THROW_ON_ERROR);
$media = json_decode(file_get_contents($artifacts . '/media.json'), true, 512, JSON_THROW_ON_ERROR);
if (hash_file('sha256', $plan['source_csv']) !== $plan['source_sha256']) {
    WP_CLI::error('Supplier CSV changed after preparation.');
}
require_once __DIR__ . '/MediaImporter.php';
require_once __DIR__ . '/CatalogImporter.php';
// Explicit owner authorization: configure local catalog for UAH, centimetres and kilograms.
update_option('woocommerce_currency', 'UAH');
update_option('woocommerce_dimension_unit', 'cm');
update_option('woocommerce_weight_unit', 'kg');
$importer = new \BabyKangaroo\Import\CatalogImporter(
    $plan, new \BabyKangaroo\Import\MediaImporter($media), $artifacts . '/receipt.json', $policy
);
$importer->run();
