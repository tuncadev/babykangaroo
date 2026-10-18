<?php
declare(strict_types=1);
namespace BabyKangaroo\NovaPoshta;

defined('ABSPATH') || exit;

/**
 * Door delivery (owner decision 2026-10-18): branch delivery is free; for the courier the shop adds Nova Poshta's
 * parcel tariff to the order, so the customer pays it to us. Tariff «Україна» from 13.04.2026 by the cart's total
 * weight: up to 1 kg 80, up to 2 kg 90, up to 10 kg 135, heavier 200 грн (the table stops at 30 kg; furniture pays
 * the top band). The weight comes from babykangaroo-packaging (`babykangaroo_cart_parcel`); unknown weight = top band.
 * Shown to the storefront in the Store API cart (extensions.babykangaroo-nova-poshta.courierFee) and added to the
 * order as a fee line when the customer chose the courier.
 */
final class CourierFee
{
    /** [up to kg, грн] */
    private const TARIFF = [[1, 80], [2, 90], [10, 135]];
    private const TOP = 200;
    private const META = '_bk_courier_fee';
    public const LABEL = 'Доставка кур’єром до дверей (Нова пошта)';

    public function register(): void
    {
        $extend = function (): void {
            if (!function_exists('woocommerce_store_api_register_endpoint_data')) {
                return;
            }
            woocommerce_store_api_register_endpoint_data([
                'endpoint' => \Automattic\WooCommerce\StoreApi\Schemas\V1\CartSchema::IDENTIFIER,
                'namespace' => 'babykangaroo-nova-poshta',
                'data_callback' => fn (): array => ['courierFee' => $this->forCart()],
                'schema_callback' => static fn (): array => [],
                'schema_type' => ARRAY_A,
            ]);
        };
        did_action('woocommerce_blocks_loaded') ? $extend() : add_action('woocommerce_blocks_loaded', $extend);
    }

    public static function forWeight(float $kg): int
    {
        if ($kg <= 0) {
            return self::TOP;
        }
        foreach (self::TARIFF as [$limit, $price]) {
            if ($kg <= $limit) {
                return $price;
            }
        }
        return self::TOP;
    }

    public function forCart(): int
    {
        $parcel = apply_filters('babykangaroo_cart_parcel', null);
        return self::forWeight(is_array($parcel) ? (float) ($parcel['weight'] ?? 0) : 0.0);
    }

    /** Store API checkout: one fee line for door delivery (re-created on every attempt), none for a branch. */
    public function apply(\WC_Order $order, bool $courier): void
    {
        foreach ($order->get_items('fee') as $id => $item) {
            if ($item->get_meta(self::META)) {
                $order->remove_item($id);
            }
        }
        if ($courier) {
            $fee = new \WC_Order_Item_Fee();
            $fee->set_name(self::LABEL);
            $fee->set_amount((string) $this->forCart());
            $fee->set_total((string) $this->forCart());
            $fee->set_tax_status('none');
            $fee->add_meta_data(self::META, '1', true);
            $order->add_item($fee);
        }
        $order->calculate_totals(false);
    }
}
