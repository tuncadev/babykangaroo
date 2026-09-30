<?php
/**
 * Plugin Name: BabyKangaroo Supplier Source
 * Description: Admin-only source and review details for imported Viorina products.
 */
if (!defined('ABSPATH')) {
    exit;
}
require_once __DIR__ . '/babykangaroo-product-source/SourcePanel.php';
(new \BabyKangaroo\Supplier\SourcePanel())->register();
