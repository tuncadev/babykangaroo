<?php
declare(strict_types=1);
namespace BabyKangaroo\Accounts;

defined('ABSPATH') || exit;

/**
 * The signed-in customer's WooCommerce orders. Only orders that carry the customer's ID are shown:
 * orders placed while signed in are attached by claim(); earlier guest orders are not matched by
 * email, because registration does not prove the address belongs to the customer.
 * The waybill (ТТН) and expected delivery come from the babykangaroo_order_shipment filter (Nova Poshta plugin).
 */
final class Orders
{
    private const STATUSES = ['pending', 'processing', 'on-hold', 'shipped', 'completed', 'cancelled', 'refunded', 'failed'];
    private const CLAIM_WINDOW = 2 * HOUR_IN_SECONDS;

    /** @return array{orders: list<array<string, mixed>>, total: int} */
    public function recent(\WP_User $user, int $limit): array
    {
        $result = wc_get_orders([
            'customer_id' => $user->ID, 'status' => self::STATUSES, 'limit' => $limit,
            'orderby' => 'date', 'order' => 'DESC', 'paginate' => true,
        ]);
        return ['orders' => array_map([$this, 'view'], $result->orders), 'total' => (int) $result->total];
    }

    /** Orders on their way («В дорозі»). */
    public function inTransitCount(\WP_User $user): int
    {
        if (!array_key_exists('wc-shipped', wc_get_order_statuses())) {
            return 0;
        }
        return count(wc_get_orders(['customer_id' => $user->ID, 'status' => ['shipped'], 'limit' => -1, 'return' => 'ids']));
    }

    /** The customer's own order by its number, or null. */
    public function find(\WP_User $user, string $number): ?\WC_Order
    {
        $order = ctype_digit($number) ? wc_get_order((int) $number) : null;
        return $order instanceof \WC_Order && $order->get_customer_id() === $user->ID && $order->has_status(self::STATUSES) ? $order : null;
    }

    /** Full order for the detail page: the list view plus totals. */
    public function detail(\WC_Order $order): array
    {
        return $this->view($order) + [
            'subtotal' => (float) $order->get_subtotal(),
            'shipping' => (float) $order->get_shipping_total() + (float) $order->get_shipping_tax(),
            'discount' => (float) $order->get_discount_total(),
            'note' => wp_strip_all_tags((string) $order->get_customer_note()),
        ];
    }

    /** Unpaid order with an online payment provider that can take a new payment attempt now. */
    public function payable(\WC_Order $order): bool
    {
        $gateway = wc_get_payment_gateway_by_order($order);
        return $gateway instanceof \BabyKangaroo\Payments\ProviderGateway && $order->needs_payment() && $gateway->is_available();
    }

    /** "<id>.<order key>" for the storefront's payment flow (never sent to the browser). */
    public function paymentReference(\WC_Order $order): string
    {
        return $order->get_id() . '.' . $order->get_order_key();
    }

    /**
     * Cart lines to order the same again: product or variation ID, its attributes as the Store API expects
     * them, add-on IDs and quantity. Lines whose product is gone or not purchasable are listed as unavailable.
     * @return list<array<string, mixed>>
     */
    public function reorderLines(\WC_Order $order): array
    {
        $lines = [];
        foreach ($order->get_items() as $item) {
            if (!$item instanceof \WC_Order_Item_Product) {
                continue;
            }
            $product = $item->get_product();
            $parent = $product && $product->get_parent_id() ? wc_get_product($product->get_parent_id()) : $product;
            $available = $product && $parent && $parent->get_status() === 'publish' && $product->is_purchasable() && $product->is_in_stock();
            $variation = [];
            if ($available && $product->is_type('variation')) {
                $values = wc_get_product_variation_attributes($product->get_id());
                // Stored keys, not sanitize_title() of the name (it changed with the transliteration plugin).
                foreach ($parent->get_attributes() as $key => $attribute) {
                    if (!$attribute->get_variation()) {
                        continue;
                    }
                    // An empty value is an "any" attribute: take the shopper's choice from the order line.
                    $value = (string) ($values['attribute_' . $key] ?? '') ?: (string) $item->get_meta($key);
                    $variation[] = ['attribute' => $attribute->get_name(), 'value' => $value];
                }
            }
            $lines[] = [
                'id' => $product ? $product->get_id() : 0,
                'name' => wp_strip_all_tags($item->get_name()),
                'quantity' => max(1, (int) $item->get_quantity()),
                'variation' => $variation,
                'addons' => array_values(array_map('strval', (array) $item->get_meta('_bk_addons'))),
                'available' => $available,
            ];
        }
        return $lines;
    }

    /** Attaches an order the customer has just placed as a guest (same browser, order key as proof). */
    public function claim(\WP_User $user, int $id, string $key): bool
    {
        $order = wc_get_order($id);
        if (!$order instanceof \WC_Order || $key === '' || !hash_equals($order->get_order_key(), $key)) {
            return false;
        }
        if ($order->get_customer_id() === $user->ID) {
            return true;
        }
        $created = $order->get_date_created();
        if ($order->get_customer_id() !== 0 || !$created || time() - $created->getTimestamp() > self::CLAIM_WINDOW) {
            return false;
        }
        $order->set_customer_id($user->ID);
        $order->add_order_note('Замовлення прив’язано до кабінету покупця.');
        $order->save();
        return true;
    }

    /** @return array<string, mixed> */
    private function view(\WC_Order $order): array
    {
        $shipping = $order->get_items('shipping');
        $line = reset($shipping);
        $branch = $line instanceof \WC_Order_Item_Shipping ? (string) $line->get_meta('wcus_warehouse_name') : '';
        $city = $line instanceof \WC_Order_Item_Shipping ? (string) $line->get_meta('wcus_city_name') : '';
        $shipment = apply_filters('babykangaroo_order_shipment', ['ttn' => '', 'eta' => ''], $order);
        return [
            'id' => $order->get_id(),
            'number' => $order->get_order_number(),
            'date' => $order->get_date_created()?->format('c') ?? '',
            'status' => $order->get_status(),
            'total' => (float) $order->get_total(),
            'items' => array_values(array_map([$this, 'item'], array_filter($order->get_items(), static fn ($item) => $item instanceof \WC_Order_Item_Product))),
            'delivery' => [
                'method' => $line instanceof \WC_Order_Item_Shipping ? ($branch !== '' ? 'branch' : 'courier') : '',
                'title' => $line instanceof \WC_Order_Item_Shipping ? wp_strip_all_tags($line->get_name()) : '',
                'city' => $city !== '' ? $city : $order->get_shipping_city(),
                'line' => $branch !== '' ? $branch : trim($order->get_shipping_address_1() . ' ' . $order->get_shipping_address_2()),
                'ttn' => (string) ($shipment['ttn'] ?? ''),
                'eta' => (string) ($shipment['eta'] ?? ''),
            ],
            'payment' => wp_strip_all_tags($order->get_payment_method_title()),
            'paid' => $order->is_paid(),
            'payable' => $this->payable($order),
        ];
    }

    /** @return array<string, mixed> */
    private function item(\WC_Order_Item_Product $item): array
    {
        $product = $item->get_product();
        $parent = $product && $product->get_parent_id() ? wc_get_product($product->get_parent_id()) : $product;
        $image = $product ? (int) $product->get_image_id() : 0;
        if (!$image && $parent) {
            $image = (int) $parent->get_image_id();
        }
        $options = [];
        foreach ($item->get_formatted_meta_data('_', true) as $meta) {
            $options[] = wp_strip_all_tags((string) $meta->display_value);
        }
        $quantity = max(1, (int) $item->get_quantity());
        $total = (float) $item->get_total() + (float) $item->get_total_tax();
        return [
            'name' => wp_strip_all_tags($item->get_name()),
            'quantity' => $quantity,
            'option' => trim(implode(' · ', array_filter(array_map('trim', $options)))),
            'image' => $image ? (string) wp_get_attachment_image_url($image, 'woocommerce_thumbnail') : '',
            'slug' => $parent && $parent->get_status() === 'publish' ? $parent->get_slug() : '',
            'price' => $total / $quantity,
            'total' => $total,
        ];
    }
}
