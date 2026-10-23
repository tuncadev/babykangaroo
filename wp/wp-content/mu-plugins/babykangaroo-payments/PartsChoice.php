<?php
declare(strict_types=1);
namespace BabyKangaroo\Payments;

use Automattic\WooCommerce\StoreApi\Exceptions\RouteException;

defined('ABSPATH') || exit;

/** Stores the number of installment payments the storefront sends as Store API payment_data (bk_parts). */
final class PartsChoice
{
    public function __construct(private readonly ProviderGateway $gateway)
    {
    }

    public function register(): void
    {
        add_action('woocommerce_store_api_checkout_update_order_from_request', [$this, 'update'], 10, 2);
    }

    public function update(\WC_Order $order, \WP_REST_Request $request): void
    {
        $provider = $this->gateway->provider;
        if ($order->get_payment_method() !== $this->gateway->id || !$provider instanceof MonobankPartsProvider) {
            return;
        }
        $parts = 0;
        foreach ((array) $request->get_param('payment_data') as $item) {
            if (is_array($item) && ($item['key'] ?? '') === 'bk_parts') {
                $parts = (int) ($item['value'] ?? 0);
            }
        }
        if (!in_array($parts, $provider->parts(), true)) {
            throw new RouteException('babykangaroo_invalid_parts', 'Оберіть кількість платежів зі списку.', 400);
        }
        $order->update_meta_data(MonobankPartsProvider::PARTS_META, $parts);
    }
}
