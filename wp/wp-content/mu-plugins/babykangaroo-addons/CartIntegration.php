<?php
declare(strict_types=1);
namespace BabyKangaroo\Addons;

defined('ABSPATH') || exit;

/**
 * Add-ons in the cart. The client only sends add-on IDs (`bk_addons` on the Store API add-item
 * request). Prices always come from the product's own add-on data, recalculated on every total.
 */
final class CartIntegration
{
    public function __construct(private readonly AddonRepository $repository)
    {
    }

    public function register(): void
    {
        add_filter('woocommerce_store_api_add_to_cart_data', [$this, 'fromRequest'], 10, 2);
        add_action('woocommerce_before_calculate_totals', [$this, 'prices'], 20);
        add_filter('woocommerce_get_item_data', [$this, 'display'], 10, 2);
        add_action('woocommerce_checkout_create_order_line_item', [$this, 'orderMeta'], 10, 3);
        add_filter('babykangaroo_product_choice', [$this, 'choice'], 10, 2);
    }

    /** Store API add-item: keep only add-on IDs actually offered for this product/variation. */
    public function fromRequest(array $data, \WP_REST_Request $request): array
    {
        $requested = $request->get_param('bk_addons');
        if (! is_array($requested) || ! $requested) {
            return $data;
        }
        $product = wc_get_product((int) $data['id']);
        if (! $product) {
            return $data;
        }
        $offered = $this->repository->offered($product);
        $chosen = [];
        foreach (array_slice($requested, 0, 20) as $id) {
            $id = sanitize_title((string) $id);
            if (! isset($offered[$id])) {
                throw new \Automattic\WooCommerce\StoreApi\Exceptions\RouteException(
                    'bk_addon_unavailable', 'Обрана додаткова опція недоступна для цього варіанта.', 400);
            }
            $chosen[$id] = $id;
        }
        sort($chosen);
        // Part of cart_item_data, so the same product with different add-ons is a separate line.
        $data['cart_item_data']['bk_addons'] = array_values($chosen);
        return $data;
    }

    /** Recalculate each line from the product's current price plus its current add-on prices. */
    public function prices(\WC_Cart $cart): void
    {
        foreach ($cart->get_cart() as $item) {
            if (empty($item['bk_addons'])) {
                continue;
            }
            $fresh = wc_get_product($item['variation_id'] ?: $item['product_id']);
            if (! $fresh) {
                continue;
            }
            $offered = $this->repository->offered($fresh);
            $total = (float) $fresh->get_price();
            foreach ($item['bk_addons'] as $id) {
                $total += $offered[$id]['price'] ?? 0;
            }
            $item['data']->set_price($total);
        }
    }

    public function display(array $data, array $item): array
    {
        if (empty($item['bk_addons'])) {
            return $data;
        }
        $offered = $this->repository->offered(wc_get_product($item['variation_id'] ?: $item['product_id']));
        foreach ($item['bk_addons'] as $id) {
            if (isset($offered[$id])) {
                $data[] = ['key' => 'Додатково', 'value' => $offered[$id]['label'] . ' (+' . self::money($offered[$id]['price']) . ')'];
            }
        }
        return $data;
    }

    public function orderMeta(\WC_Order_Item_Product $orderItem, string $key, array $values): void
    {
        if (empty($values['bk_addons'])) {
            return;
        }
        $offered = $this->repository->offered(wc_get_product($values['variation_id'] ?: $values['product_id']));
        $lines = [];
        foreach ($values['bk_addons'] as $id) {
            if (isset($offered[$id])) {
                $lines[] = $offered[$id]['label'] . ' (+' . self::money($offered[$id]['price']) . ')';
            }
        }
        $orderItem->add_meta_data('Додатково', implode('; ', $lines));
        $orderItem->add_meta_data('_bk_addons', $values['bk_addons']);
    }

    /** Whole hryvnias, Ukrainian grouping: 3 380 ₴ (owner rule: no kopecks). */
    private static function money(float $amount): string
    {
        return number_format(ceil(round($amount, 6)), 0, '', "\u{00A0}") . "\u{00A0}₴";
    }

    /** Options endpoint: list the add-ons offered for each variation. */
    public function choice(array $choice, \WC_Product $product): array
    {
        $choice['addons'] = array_values($this->repository->offered($product));
        return $choice;
    }
}
