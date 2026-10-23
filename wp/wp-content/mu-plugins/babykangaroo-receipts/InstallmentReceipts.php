<?php
declare(strict_types=1);
namespace BabyKangaroo\Receipts;

defined('ABSPATH') || exit;

/**
 * Installment purchases («Покупка частинами monobank», gateway bk_monoparts): the shop confirms the purchase as
 * soon as the buyer approves it (owner decision 2026-10-23), and the order is then paid; the sale receipt with
 * payment form «Кредит» is issued at that moment.
 */
final class InstallmentReceipts
{
    public const GATEWAY = 'bk_monoparts';

    public function __construct(private readonly ReceiptIssuer $issuer, private readonly SaleReceipt $receipt)
    {
    }

    public function register(): void
    {
        add_action('woocommerce_payment_complete', function ($orderId): void {
            $order = wc_get_order($orderId);
            if ($order instanceof \WC_Order && $order->get_payment_method() === self::GATEWAY && $this->issuer->ready()) {
                $this->issuer->issue($order, $this->receipt, 'покупку частинами підтверджено');
            }
        });
    }
}
