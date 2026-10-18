<?php
declare(strict_types=1);
namespace BabyKangaroo\Packaging;

defined('ABSPATH') || exit;

/**
 * Fills WC Ukr Shipping's waybill (ТТН) form with one place per box of every ordered unit and add-on,
 * instead of its single parcel of summed weight. The form is filled only when every line has boxes, or at
 * least a WooCommerce weight and size to stand in as one place; otherwise it keeps the plugin's own values.
 * Waybills created automatically by Smarty Parcel automation rules bypass this form and are not covered.
 */
final class TtnForm
{
    public function __construct(private readonly OrderPackaging $orders)
    {
    }

    public function register(): void
    {
        add_filter('wcus_collect_ttn_form', [$this, 'fill'], 20, 2);
    }

    /** @param array<string, mixed> $data */
    public function fill($data, $order)
    {
        if (!is_array($data) || !$order instanceof \WC_Order || !isset($data['ttn']) || !is_array($data['ttn'])) {
            return $data;
        }
        $boxes = [];
        foreach ($order->get_items() as $item) {
            if (!$item instanceof \WC_Order_Item_Product) {
                continue;
            }
            $complete = true;
            $line = $this->orders->lineBoxes($item, $complete);
            if (!$line) {
                $line = self::fromWooCommerce($item);
                if (!$line) {
                    return $data; // a line without any size data: leave the form to the plugin's defaults
                }
            }
            $boxes = array_merge($boxes, $line);
        }
        if (!$boxes) {
            return $data;
        }
        $seats = [];
        foreach ($boxes as $index => $box) {
            $seats[] = ['id' => $index, 'weight' => $box['weight'], 'length' => (int) ceil($box['length']),
                        'width' => (int) ceil($box['width']), 'height' => (int) ceil($box['height']), 'special' => 0];
        }
        $data['ttn']['global_params'] = false;
        $data['ttn']['seats'] = $seats;
        $data['ttn']['seats_amount'] = count($seats);
        $data['ttn']['weight'] = Boxes::weight($boxes);
        return $data;
    }

    /** One place per unit from the product's WooCommerce weight and size (products without boxes yet). */
    private static function fromWooCommerce(\WC_Order_Item_Product $item): array
    {
        $product = $item->get_product();
        if (!$product) {
            return [];
        }
        $box = Boxes::sanitize([['weight' => $product->get_weight(), 'length' => $product->get_length(),
                                 'width' => $product->get_width(), 'height' => $product->get_height()]]);
        return $box ? array_fill(0, max(1, (int) $item->get_quantity()), $box[0]) : [];
    }
}
