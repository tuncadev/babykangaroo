<?php
declare(strict_types=1);
namespace BabyKangaroo\NovaPoshta;

use Automattic\WooCommerce\StoreApi\Exceptions\RouteException;

defined('ABSPATH') || exit;

/**
 * The storefront sends the chosen city and branch as Store API payment_data (bk_np_delivery, bk_np_city,
 * bk_np_branch). They are checked against the directory and written where WC Ukr Shipping keeps them:
 * the shipping line's wcus_* meta and the order addresses (city, branch or street, oblast).
 */
final class OrderDelivery
{
    private const METHOD = 'nova_poshta_shipping';

    public function __construct(private readonly Directory $directory, private readonly CourierFee $courierFee)
    {
    }

    public function register(): void
    {
        add_action('woocommerce_store_api_checkout_update_order_from_request', [$this, 'update'], 5, 2);
    }

    public function update(\WC_Order $order, \WP_REST_Request $request): void
    {
        $data = [];
        foreach ((array) $request->get_param('payment_data') as $item) {
            if (is_array($item) && isset($item['key'])) {
                $data[(string) $item['key']] = (string) ($item['value'] ?? '');
            }
        }
        $lines = $order->get_items('shipping');
        $line = reset($lines);
        if (!$line instanceof \WC_Order_Item_Shipping || $line->get_method_id() !== self::METHOD) {
            return;
        }
        foreach ([$order->get_billing_first_name(), $order->get_billing_last_name()] as $name) {
            if (!preg_match("/^[\\p{Cyrillic}'’ʼ\\s-]+$/u", trim($name))) {
                throw new RouteException('babykangaroo_cyrillic_name', 'Нова пошта приймає лише ім’я та прізвище кирилицею.', 400);
            }
        }
        $courier = ($data['bk_np_delivery'] ?? '') === 'courier';
        $city = $this->directory->city($data['bk_np_city'] ?? '');
        $branch = $city && !$courier ? $this->directory->branch($data['bk_np_branch'] ?? '', $city['ref']) : null;
        if (!$city || (!$courier && !$branch)) {
            throw new RouteException('babykangaroo_invalid_np_selection', $courier ? 'Оберіть місто доставки зі списку.' : 'Оберіть відділення або поштомат Нової пошти у вибраному місті.', 400);
        }
        if ($branch) {
            // Always recalculate with this Woo cart; never accept picker/checkout request measurements.
            $parcel = apply_filters('babykangaroo_cart_parcel', null);
            if (BranchEligibility::enforced()) {
                $packed = is_array($parcel) ? ($parcel['branchRequirements'] ?? null) : null;
                if (!is_array($packed)) {
                    throw new RouteException('babykangaroo_np_packaging_unknown',
                        'Не можемо підтвердити доставку у відділення: бракує параметрів пакування. Оберіть доставку кур’єром або зверніться до нас.', 400);
                }
                if (!$this->directory->accepts($branch['ref'], $packed)) {
                    throw new RouteException('babykangaroo_np_branch_too_small',
                        'Обране відділення не приймає це замовлення за вагою або габаритами. Оберіть інше відділення зі списку.', 400);
                }
            } elseif (is_array($parcel) && !$this->directory->acceptsLegacy($branch['ref'], $parcel)) {
                throw new RouteException('babykangaroo_np_branch_too_small', sprintf(
                    'Обране відділення не приймає це замовлення (%s кг, найважче місце %s кг). Оберіть інше відділення — список на кроці доставки показує лише ті, що підходять.',
                    wc_format_localized_decimal((string) $parcel['weight']), wc_format_localized_decimal((string) $parcel['place'])), 400);
            }
        }
        foreach (['wcus_settlement_ref', 'wcus_settlement_full', 'wcus_settlement_name', 'wcus_settlement_area', 'wcus_settlement_region', 'wcus_street_ref', 'wcus_street_name', 'wcus_street_full', 'wcus_house', 'wcus_flat', 'wcus_api_address', 'wcus_warehouse_ref', 'wcus_warehouse_name'] as $key) {
            $line->delete_meta_data($key);
        }
        $line->update_meta_data('wcus_city_ref', $city['ref']);
        $line->update_meta_data('wcus_city_name', $city['name']);
        if ($branch) {
            $line->update_meta_data('wcus_warehouse_ref', $branch['ref']);
            $line->update_meta_data('wcus_warehouse_name', $branch['name']);
        }
        $line->save();
        foreach (['billing', 'shipping'] as $type) {
            $order->{"set_{$type}_city"}($city['name']);
            $order->{"set_{$type}_state"}($city['state']);
            $order->{"set_{$type}_postcode"}('');
            $order->{"set_{$type}_country"}('UA');
            if ($branch) {
                $order->{"set_{$type}_address_1"}($branch['name']);
                $order->{"set_{$type}_address_2"}('');
            }
        }
        $order->update_meta_data('wcus_data_version', '3');
        $this->courierFee->apply($order, $courier);
    }
}
