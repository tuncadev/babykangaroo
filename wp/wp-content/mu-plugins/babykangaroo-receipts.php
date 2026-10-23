<?php
/**
 * Plugin Name: BabyKangaroo Receipts
 * Description: Fiscal receipts through Vchasno.Kasa for cash-on-delivery orders (Nova Poshta «Контроль оплати»), issued when the buyer picks up and pays.
 *
 * Owner decisions 2026-10-23: COD runs through Nova Poshta «Контроль оплати»; the receipt shows payment form
 * «Платіж NovaPay» (20) and is e-mailed by Vchasno.Kasa; after the receipt the order becomes «Виконано».
 * Card payments are fiscalized by the payment providers (monopay via its PRRO link), not here.
 * Settings are wp-config constants written by deploy/setup-server.sh: BK_VCHASNO_KASA_TOKEN (cash register
 * token), BK_NOVA_POSHTA_API_KEY; optional BK_VCHASNO_COD_PAY_TYPE (default 20) and BK_VCHASNO_TAX_GROUP (default 2, без ПДВ).
 */
if (!defined('ABSPATH')) {
    exit;
}
add_action('plugins_loaded', static function (): void {
    if (!class_exists('WooCommerce')) {
        return;
    }
    foreach (['VchasnoKasa', 'NovaPoshtaTracking', 'CodReceipt', 'CodReceipts'] as $class) {
        require_once __DIR__ . "/babykangaroo-receipts/$class.php";
    }
    $kasa = new \BabyKangaroo\Receipts\VchasnoKasa(defined('BK_VCHASNO_KASA_TOKEN') ? (string) BK_VCHASNO_KASA_TOKEN : '');
    $tracking = new \BabyKangaroo\Receipts\NovaPoshtaTracking(defined('BK_NOVA_POSHTA_API_KEY') ? (string) BK_NOVA_POSHTA_API_KEY : '');
    $receipt = new \BabyKangaroo\Receipts\CodReceipt(
        defined('BK_VCHASNO_COD_PAY_TYPE') ? (int) BK_VCHASNO_COD_PAY_TYPE : 20,
        defined('BK_VCHASNO_TAX_GROUP') ? (int) BK_VCHASNO_TAX_GROUP : 2,
    );
    (new \BabyKangaroo\Receipts\CodReceipts($kasa, $tracking, $receipt))->register();
}, 20);
