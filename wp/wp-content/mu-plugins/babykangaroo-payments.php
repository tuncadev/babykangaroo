<?php
/**
 * Plugin Name: BabyKangaroo Payments
 * Description: Online card payments through the monopay hosted payment page (cards, Apple Pay, Google Pay) and «Покупка частинами monobank»; one gateway per provider.
 *
 * Each provider is a small class behind the Provider interface; ProviderGateway turns it into a
 * WooCommerce gateway with its own settings (WooCommerce → Settings → Payments). Adding LiqPay means
 * one more Provider class and one line in the list below.
 */
if (!defined('ABSPATH')) {
    exit;
}
add_action('plugins_loaded', static function (): void {
    if (!class_exists('WooCommerce')) {
        return;
    }
    // Loaded here because ProviderGateway extends WC_Payment_Gateway.
    foreach (['Provider', 'Refunds', 'PaymentState', 'Charge', 'Money', 'StorefrontUrls', 'MonobankBasket', 'MonobankProvider', 'MonobankPartsProvider', 'ProviderGateway', 'PartsChoice', 'BankTransfer', 'OrderPayments', 'AnalyticsReceipt', 'AnalyticsIdentity', 'RestController', 'CheckoutAddress'] as $class) {
        require_once __DIR__ . "/babykangaroo-payments/$class.php";
    }
    $providers = [new \BabyKangaroo\Payments\MonobankProvider(), new \BabyKangaroo\Payments\MonobankPartsProvider()];
    $gateways = array_map(static fn ($provider) => new \BabyKangaroo\Payments\ProviderGateway($provider), $providers);
    (new \BabyKangaroo\Payments\PartsChoice($gateways[1]))->register();
    add_filter('woocommerce_payment_gateways', static fn (array $list): array => array_merge($list, $gateways));
    $bank = new \BabyKangaroo\Payments\BankTransfer();
    $bank->register();
    $payments = new \BabyKangaroo\Payments\OrderPayments($bank);
    (new \BabyKangaroo\Payments\RestController($payments, $bank))->register();
    (new \BabyKangaroo\Payments\AnalyticsIdentity($payments))->register();
    (new \BabyKangaroo\Payments\CheckoutAddress())->register();
}, 20);
