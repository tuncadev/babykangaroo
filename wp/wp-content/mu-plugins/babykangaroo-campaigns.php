<?php
/** Plugin Name: BabyKangaroo Campaigns
 * Description: Public campaign presentation settings; WooCommerce owns products, terms, prices and checkout.
 */
defined('ABSPATH') || exit;
require_once __DIR__ . '/babykangaroo-campaigns/Settings.php';
require_once __DIR__ . '/babykangaroo-campaigns/Admin.php';
$bkCampaignSettings = new \BabyKangaroo\Campaigns\Settings();
$bkCampaignSettings->register();
(new \BabyKangaroo\Campaigns\Admin($bkCampaignSettings))->register();
unset($bkCampaignSettings);
