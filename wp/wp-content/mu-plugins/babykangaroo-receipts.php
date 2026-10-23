<?php
/**
 * Plugin Name: BabyKangaroo Receipts
 * Description: Fiscal receipts through Vchasno.Kasa for cash-on-delivery orders (on pickup) and installment purchases (on confirmation).
 *
 * Owner decisions 2026-10-23: COD runs through Nova Poshta «Контроль оплати»; its receipt shows payment form
 * «Платіж NovaPay» (20), is e-mailed by Vchasno.Kasa, and the order then becomes «Виконано». Installment
 * purchases («Покупка частинами monobank») get a receipt with payment form «Кредит» (5) when confirmed.
 * Card payments are fiscalized by the payment providers (monopay via its PRRO link), not here.
 * Settings are wp-config constants written by deploy/setup-server.sh: BK_VCHASNO_KASA_TOKEN (cash register
 * token), BK_NOVA_POSHTA_API_KEY; optional BK_VCHASNO_COD_PAY_TYPE (default 20), BK_VCHASNO_CREDIT_PAY_TYPE
 * (default 5) and BK_VCHASNO_TAX_GROUP (default 2, без ПДВ).
 */
if (!defined('ABSPATH')) {
    exit;
}
add_action('plugins_loaded', static function (): void {
    if (!class_exists('WooCommerce')) {
        return;
    }
    foreach (['VchasnoKasa', 'NovaPoshtaTracking', 'SaleReceipt', 'ReceiptIssuer', 'CodReceipts', 'InstallmentReceipts', 'ReceiptAction'] as $class) {
        require_once __DIR__ . "/babykangaroo-receipts/$class.php";
    }
    $issuer = new \BabyKangaroo\Receipts\ReceiptIssuer(new \BabyKangaroo\Receipts\VchasnoKasa(defined('BK_VCHASNO_KASA_TOKEN') ? (string) BK_VCHASNO_KASA_TOKEN : ''));
    $tracking = new \BabyKangaroo\Receipts\NovaPoshtaTracking(defined('BK_NOVA_POSHTA_API_KEY') ? (string) BK_NOVA_POSHTA_API_KEY : '');
    $tax = defined('BK_VCHASNO_TAX_GROUP') ? (int) BK_VCHASNO_TAX_GROUP : 2;
    $cod = new \BabyKangaroo\Receipts\SaleReceipt(defined('BK_VCHASNO_COD_PAY_TYPE') ? (int) BK_VCHASNO_COD_PAY_TYPE : 20, $tax);
    $credit = new \BabyKangaroo\Receipts\SaleReceipt(defined('BK_VCHASNO_CREDIT_PAY_TYPE') ? (int) BK_VCHASNO_CREDIT_PAY_TYPE : 5, $tax);
    (new \BabyKangaroo\Receipts\CodReceipts($issuer, $tracking, $cod))->register();
    (new \BabyKangaroo\Receipts\InstallmentReceipts($issuer, $credit))->register();
    (new \BabyKangaroo\Receipts\ReceiptAction($issuer, [
        \BabyKangaroo\Receipts\CodReceipts::GATEWAY => $cod,
        \BabyKangaroo\Receipts\InstallmentReceipts::GATEWAY => $credit,
    ]))->register();
}, 20);
