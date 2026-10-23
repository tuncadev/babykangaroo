<?php
declare(strict_types=1);
namespace BabyKangaroo\Receipts;

defined('ABSPATH') || exit;

/**
 * The Vchasno.Kasa sale receipt (task 1) of an order: products at their own price with the discount per line,
 * plus paid shipping and fees, paid in full by one payment form (NovaPay for cash on delivery, «Кредит» for installments).
 */
final class SaleReceipt
{
    private const NAME_LENGTH = 128;

    public function __construct(private readonly int $payType, private readonly int $taxGroup)
    {
    }

    /** Tag of the order's sale receipt: Vchasno.Kasa never makes a second receipt for the same tag. */
    public static function tag(\WC_Order $order): string
    {
        return 'bk-order-' . $order->get_id() . '-sale';
    }

    /** @return array<string, mixed>|null Null when the receipt lines do not add up to the order total. */
    public function task(\WC_Order $order): ?array
    {
        $rows = [];
        foreach ($order->get_items(['line_item', 'shipping', 'fee']) as $item) {
            $row = $this->row($item);
            if ($row !== null) {
                $rows[] = $row;
            }
        }
        $total = round((float) $order->get_total(), 2);
        $lines = array_sum(array_map(static fn (array $row): float => round($row['cost'] - $row['disc'], 2), $rows));
        if ($rows === [] || abs($lines - $total) >= 0.005) {
            return null;
        }
        $task = [
            'tag' => self::tag($order),
            'fiscal' => [
                'task' => 1,
                'receipt' => [
                    'sum' => $total,
                    'comment_down' => sprintf('Замовлення №%s, BabyKangaroo', $order->get_order_number()),
                    'rows' => $rows,
                    'pays' => [['type' => $this->payType, 'sum' => $total]],
                ],
            ],
        ];
        if (is_email($order->get_billing_email())) {
            $task['userinfo'] = ['email' => $order->get_billing_email()]; // Vchasno.Kasa e-mails the receipt link
        }
        return $task;
    }

    /** @return array<string, mixed>|null */
    private function row(\WC_Order_Item $item): ?array
    {
        $total = round((float) $item->get_total() + (float) $item->get_total_tax(), 2);
        if ($total <= 0) {
            return null;
        }
        $row = ['name' => mb_substr(wp_strip_all_tags($item->get_name()), 0, self::NAME_LENGTH), 'taxgrp' => $this->taxGroup];
        if (!$item instanceof \WC_Order_Item_Product) {
            $name = $item instanceof \WC_Order_Item_Shipping ? 'Доставка: ' . $row['name'] : $row['name'];
            return ['name' => mb_substr($name, 0, self::NAME_LENGTH), 'cnt' => 1, 'price' => $total, 'cost' => $total, 'disc' => 0] + $row;
        }
        $qty = max(1, (int) $item->get_quantity());
        $cost = max($total, round((float) $item->get_subtotal() + (float) $item->get_subtotal_tax(), 2));
        $product = $item->get_product();
        $sku = $product ? trim((string) $product->get_sku()) : '';
        return $row + [
            'code' => $sku !== '' ? $sku : 'product-' . ($item->get_variation_id() ?: $item->get_product_id()),
            'cnt' => $qty,
            'price' => round($cost / $qty, 2),
            'cost' => $cost,
            'disc' => round($cost - $total, 2),
        ];
    }
}
