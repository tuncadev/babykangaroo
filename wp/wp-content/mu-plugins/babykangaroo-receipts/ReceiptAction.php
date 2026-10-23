<?php
declare(strict_types=1);
namespace BabyKangaroo\Receipts;

defined('ABSPATH') || exit;

/** Order action «Видати фіскальний чек (Вчасно.Каса)» for orders whose payment method has a receipt and has none yet. */
final class ReceiptAction
{
    private const ACTION = 'bk_vchasno_receipt';

    /** @param array<string, SaleReceipt> $receipts Payment method id => its receipt. */
    public function __construct(private readonly ReceiptIssuer $issuer, private readonly array $receipts)
    {
    }

    public function register(): void
    {
        add_filter('woocommerce_order_actions', function (array $actions, $order = null): array {
            if ($order instanceof \WC_Order && isset($this->receipts[$order->get_payment_method()]) && !ReceiptIssuer::issued($order) && $this->issuer->ready()) {
                $actions[self::ACTION] = 'Видати фіскальний чек (Вчасно.Каса)';
            }
            return $actions;
        }, 10, 2);
        add_action('woocommerce_order_action_' . self::ACTION, function (\WC_Order $order): void {
            $receipt = $this->receipts[$order->get_payment_method()] ?? null;
            if ($receipt) {
                $order->delete_meta_data(ReceiptIssuer::META_STOP); // a manual issue overrides an earlier stop
                $this->issuer->issue($order, $receipt, 'вручну');
            }
        });
    }
}
