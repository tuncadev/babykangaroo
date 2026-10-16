<?php
declare(strict_types=1);
namespace BabyKangaroo\Accounts;

defined('ABSPATH') || exit;

/**
 * The signed-in customer's WooCommerce orders. Only orders that carry the customer's ID are shown:
 * orders placed while signed in are attached by claim(); earlier guest orders are not matched by
 * email, because registration does not prove the address belongs to the customer.
 */
final class Orders
{
    private const STATUSES = ['pending', 'processing', 'on-hold', 'completed', 'cancelled', 'refunded', 'failed'];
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

    /** Orders on their way («В дорозі»); 0 until the shipped status exists (account step 3). */
    public function inTransitCount(\WP_User $user): int
    {
        if (!array_key_exists('wc-shipped', wc_get_order_statuses())) {
            return 0;
        }
        return count(wc_get_orders(['customer_id' => $user->ID, 'status' => ['shipped'], 'limit' => -1, 'return' => 'ids']));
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
        return [
            'id' => $order->get_id(),
            'number' => $order->get_order_number(),
            'date' => $order->get_date_created()?->format('c') ?? '',
            'status' => $order->get_status(),
            'total' => (float) $order->get_total(),
            'items' => array_values(array_map([$this, 'item'], $order->get_items())),
            'delivery' => [
                'method' => $line instanceof \WC_Order_Item_Shipping ? ($branch !== '' ? 'branch' : 'courier') : '',
                'title' => $line instanceof \WC_Order_Item_Shipping ? wp_strip_all_tags($line->get_name()) : '',
                'city' => $city !== '' ? $city : $order->get_shipping_city(),
                'line' => $branch !== '' ? $branch : trim($order->get_shipping_address_1() . ' ' . $order->get_shipping_address_2()),
                'ttn' => '',
            ],
            'payment' => wp_strip_all_tags($order->get_payment_method_title()),
            'paid' => $order->is_paid(),
        ];
    }

    /** @return array<string, mixed> */
    private function item(\WC_Order_Item $item): array
    {
        $product = $item instanceof \WC_Order_Item_Product ? $item->get_product() : null;
        $image = $product ? (int) $product->get_image_id() : 0;
        if (!$image && $product && $product->get_parent_id()) {
            $image = (int) get_post_thumbnail_id($product->get_parent_id());
        }
        $options = [];
        foreach ($item->get_formatted_meta_data('_', true) as $meta) {
            $options[] = wp_strip_all_tags((string) $meta->display_value);
        }
        return [
            'name' => wp_strip_all_tags($item->get_name()),
            'quantity' => (int) $item->get_quantity(),
            'option' => trim(implode(' · ', array_filter(array_map('trim', $options)))),
            'image' => $image ? (string) wp_get_attachment_image_url($image, 'woocommerce_thumbnail') : '',
            'total' => (float) $item->get_total() + (float) $item->get_total_tax(),
        ];
    }
}
