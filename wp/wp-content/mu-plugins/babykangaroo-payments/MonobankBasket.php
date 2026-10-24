<?php
declare(strict_types=1);
namespace BabyKangaroo\Payments;

defined('ABSPATH') || exit;

/**
 * Receipt lines for monopay fiscalization (PRRO linked in web.monobank.ua): basketOrder of an invoice and
 * items of a cancel (return receipt). Amounts in kopecks; sum is the unit price, total = sum × qty, and the
 * lines must add up to the charged amount, otherwise null is returned and the payment goes without lines.
 * Tax codes are the cash register's rate codes from the Checkbox portal; monopay's own PRRO ignores them.
 */
final class MonobankBasket
{
    private const NAME_LENGTH = 128;

    /**
     * @param list<int> $taxes Tax rate codes put on every line (empty: none).
     * @return list<array<string, mixed>>|null Lines of the order (products, shipping, fees).
     */
    public static function forOrder(\WC_Order $order, array $taxes = []): ?array
    {
        $lines = self::lines($order, $order->get_items(['line_item', 'shipping', 'fee']), $taxes);
        return self::total($lines) === Money::kopecks($order) ? $lines : null;
    }

    /**
     * Lines of a refund: its own line items when they were entered, the whole order for a full refund.
     *
     * @param list<int> $taxes Tax rate codes put on every line (empty: none).
     * @return list<array<string, mixed>>|null Null when the refunded lines cannot be told.
     */
    public static function forRefund(\WC_Order $order, \WC_Order_Refund $refund, int $amount, array $taxes = []): ?array
    {
        $lines = self::lines($order, $refund->get_items(['line_item', 'shipping', 'fee']), $taxes);
        if ($lines === [] && $amount === Money::kopecks($order)) {
            $lines = self::lines($order, $order->get_items(['line_item', 'shipping', 'fee']), $taxes);
        }
        return $lines !== [] && self::total($lines) === $amount ? $lines : null;
    }

    /**
     * @param array<int, \WC_Order_Item> $items Order or refund items (refund amounts are negative).
     * @param list<int> $taxes
     * @return list<array<string, mixed>>
     */
    private static function lines(\WC_Order $order, array $items, array $taxes): array
    {
        $lines = [];
        foreach ($items as $item) {
            $total = abs((int) round(((float) $item->get_total() + (float) $item->get_total_tax()) * 100));
            if ($total === 0) {
                continue;
            }
            $qty = $item instanceof \WC_Order_Item_Product ? max(1, abs((int) $item->get_quantity())) : 1;
            $name = $item instanceof \WC_Order_Item_Shipping ? 'Доставка: ' . $item->get_name() : $item->get_name();
            $line = ['name' => mb_substr(wp_strip_all_tags($name), 0, self::NAME_LENGTH), 'unit' => $qty > 1 || $item instanceof \WC_Order_Item_Product ? 'шт.' : 'посл.', 'code' => self::code($order, $item)] + ($taxes ? ['tax' => $taxes] : []);
            // A discount can leave a line total that does not split into whole kopecks per unit:
            // the remainder goes on a separate single unit so that sum × qty stays exact.
            $unit = intdiv($total, $qty);
            $rest = $total - $unit * $qty;
            if ($rest === 0) {
                $lines[] = $line + ['qty' => $qty, 'sum' => $unit, 'total' => $total];
            } else {
                $lines[] = $line + ['qty' => $qty - 1, 'sum' => $unit, 'total' => $unit * ($qty - 1)];
                $lines[] = $line + ['qty' => 1, 'sum' => $unit + $rest, 'total' => $unit + $rest];
            }
        }
        return $lines;
    }

    private static function code(\WC_Order $order, \WC_Order_Item $item): string
    {
        if ($item instanceof \WC_Order_Item_Product) {
            $product = $item->get_product();
            $sku = $product ? trim((string) $product->get_sku()) : '';
            return $sku !== '' ? $sku : 'product-' . ($item->get_variation_id() ?: $item->get_product_id());
        }
        return $item instanceof \WC_Order_Item_Shipping ? 'shipping-' . $item->get_method_id() : 'fee-' . sanitize_title($item->get_name());
    }

    /** @param list<array<string, mixed>> $lines */
    private static function total(array $lines): int
    {
        return array_sum(array_column($lines, 'total'));
    }
}
