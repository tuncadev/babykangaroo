<?php
declare(strict_types=1);
namespace BabyKangaroo\Insights;

defined('ABSPATH') || exit;

/**
 * Checkout and online payment counters, recorded once per order line from WooCommerce itself.
 * "Paid online" uses woocommerce_payment_complete, which only payment gateways trigger (not cash on delivery).
 */
final class OrderTracking
{
    public function __construct(private readonly Settings $settings, private readonly StatsRepository $stats)
    {
    }

    public function register(): void
    {
        add_action('woocommerce_checkout_order_processed', fn ($orderId) => $this->count(wc_get_order($orderId), 'checkout'));
        add_action('woocommerce_store_api_checkout_order_processed', fn ($order) => $this->count($order, 'checkout'));
        add_action('woocommerce_payment_complete', fn ($orderId) => $this->count(wc_get_order($orderId), 'paid'));
    }

    private function count(mixed $order, string $field): void
    {
        if (!$order instanceof \WC_Order || $order->get_meta("_bk_insights_$field")) {
            return;
        }
        $order->update_meta_data("_bk_insights_$field", 1);
        $order->save_meta_data();
        if (!$this->settings->counting((string) $order->get_customer_ip_address())) {
            return;
        }
        foreach ($order->get_items() as $item) {
            if ($item instanceof \WC_Order_Item_Product && $item->get_product_id()) {
                $this->stats->add($item->get_product_id(), [$field => 1]);
            }
        }
    }
}
