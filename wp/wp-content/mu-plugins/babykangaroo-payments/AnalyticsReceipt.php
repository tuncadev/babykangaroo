<?php
declare(strict_types=1);
namespace BabyKangaroo\Payments;

defined('ABSPATH') || exit;

/**
 * Read-only analytics projection of saved Woo order totals, not a fiscal basket or proof of payment.
 * Currency, acceptance, consent and authorization must be checked by the eventual caller.
 * No order identifiers, names, metadata, or contact details cross this boundary.
 */
final class AnalyticsReceipt
{
    private const MAX_MINOR = 999_999_999_999;
    private const MAX_LINES = 200;
    private const MAX_QUANTITY = 9999;

    /**
     * @return array{version: 1, currency: 'UAH', merchandiseMinor: int, shippingMinor: int,
     *     taxMinor: int, feeMinor: int, items: list<array{itemId: string, quantity: int, netLineMinor: int}>}|null
     */
    public static function forOrder(\WC_Order $order): ?array
    {
        try {
            return self::project($order);
        } catch (\Throwable) {
            // This optional payload must not break the ordinary order-result view.
            return null;
        }
    }

    private static function project(\WC_Order $order): ?array
    {
        if ($order->get_currency() !== 'UAH' || $order->has_status('refunded')
            || self::minor($order->get_total_refunded()) !== 0 || $order->get_refunds() !== []) {
            return null;
        }
        $gross = self::minor($order->get_total());
        $shipping = self::minor($order->get_shipping_total());
        $tax = self::minor($order->get_total_tax());
        if ($gross === null || $shipping === null || $tax === null) {
            return null;
        }

        $products = $order->get_items('line_item');
        $fees = $order->get_items('fee');
        if (!is_array($products) || $products === [] || count($products) > self::MAX_LINES
            || !is_array($fees) || count($fees) > self::MAX_LINES) {
            return null;
        }

        $items = [];
        $merchandise = 0;
        foreach ($products as $product) {
            if (!$product instanceof \WC_Order_Item_Product) {
                return null;
            }
            $parent = $product->get_product_id();
            $variation = $product->get_variation_id();
            $quantity = $product->get_quantity();
            // Woo's saved line total is after discounts and excludes tax. Do not subtract coupons again.
            $net = self::minor($product->get_total());
            if (!is_int($parent) || $parent < 1 || !is_int($variation) || $variation < 0
                || !is_int($quantity) || $quantity < 1 || $quantity > self::MAX_QUANTITY || $net === null) {
                return null;
            }
            $merchandise += $net;
            if ($merchandise > self::MAX_MINOR) {
                return null;
            }
            $items[] = [
                'itemId' => (string) ($variation ?: $parent),
                'quantity' => $quantity,
                'netLineMinor' => $net,
            ];
        }
        $feeTotal = 0;
        foreach ($fees as $fee) {
            if (!$fee instanceof \WC_Order_Item_Fee) {
                return null;
            }
            // Courier/other fees stay separate from merchandise; preserve the sign.
            $net = self::minor($fee->get_total(), true);
            if ($net === null) {
                return null;
            }
            $feeTotal += $net;
        }
        if (abs($feeTotal) > self::MAX_MINOR || $merchandise + $shipping + $tax + $feeTotal !== $gross) {
            return null;
        }
        return [
            'version' => 1,
            'currency' => 'UAH',
            'merchandiseMinor' => $merchandise,
            'shippingMinor' => $shipping,
            'taxMinor' => $tax,
            'feeMinor' => $feeTotal,
            'items' => $items,
        ];
    }

    /** Exact decimal to integer kopecks; reject unsupported precision instead of rounding. */
    private static function minor(mixed $value, bool $signed = false): ?int
    {
        if (is_float($value)) {
            if (!is_finite($value)) {
                return null;
            }
            $value = json_encode($value, JSON_PRESERVE_ZERO_FRACTION);
        } elseif (is_int($value)) {
            $value = (string) $value;
        }
        if (!is_string($value) || strlen($value) > 32
            || !preg_match('/\A(-?)(0|[1-9][0-9]{0,9})(?:\.([0-9]{1,2})0*)?\z/D', $value, $parts)) {
            return null;
        }
        if ($parts[1] === '-' && !$signed) {
            return null;
        }
        $amount = (int) $parts[2] * 100 + (int) str_pad($parts[3] ?? '', 2, '0');
        return $parts[1] === '-' ? -$amount : $amount;
    }
}
