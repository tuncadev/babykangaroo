<?php
declare(strict_types=1);
namespace BabyKangaroo\Payments;

defined('ABSPATH') || exit;

/** A provider that can return money of a paid attempt from WooCommerce (Order → Refund). */
interface Refunds
{
    /**
     * Returns the refund's amount (kopecks) of the payment attempt.
     *
     * @throws \RuntimeException When the provider refuses or cannot be reached.
     */
    public function refund(\WC_Order $order, string $reference, \WC_Order_Refund $refund, int $amount): void;
}
