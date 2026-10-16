<?php
declare(strict_types=1);
namespace BabyKangaroo\NovaPoshta;

use kirillbdev\WCUkrShipping\DB\Repositories\ShippingLabelsRepository;

defined('ABSPATH') || exit;

/**
 * «В дорозі» (owner decision 2026-10-16): a WooCommerce order status between «В обробці» and «Виконано».
 * Waybills (ТТН) are created through the SmartyParcel service in WC Ukr Shipping, which stores them in its
 * labels table and fires wcus_shipping_label_created; a processing order then switches to «В дорозі» and the
 * customer gets the ShippedEmail once. The status can also be set by hand or as a bulk action.
 * Other plugins read the waybill through the babykangaroo_order_shipment filter.
 */
final class Shipment
{
    public const STATUS = 'shipped';
    private const LABEL = 'В дорозі';

    public function register(): void
    {
        add_action('init', function (): void {
            register_post_status('wc-' . self::STATUS, [
                'label' => self::LABEL,
                'public' => false,
                'exclude_from_search' => false,
                'show_in_admin_all_list' => true,
                'show_in_admin_status_list' => true,
                /* translators: %s: number of orders */
                'label_count' => _n_noop('В дорозі <span class="count">(%s)</span>', 'В дорозі <span class="count">(%s)</span>'),
            ]);
        });
        add_filter('wc_order_statuses', static function (array $statuses): array {
            $result = [];
            foreach ($statuses as $key => $label) {
                $result[$key] = $label;
                if ($key === 'wc-processing') {
                    $result['wc-' . self::STATUS] = self::LABEL;
                }
            }
            return $result;
        });
        // Shipped orders count as paid and in sales reports, like processing ones.
        add_filter('woocommerce_order_is_paid_statuses', static fn (array $statuses): array => array_merge($statuses, [self::STATUS]));
        add_filter('woocommerce_reports_order_statuses', static fn ($statuses) => is_array($statuses) ? array_merge($statuses, [self::STATUS]) : $statuses);
        foreach (['bulk_actions-edit-shop_order', 'bulk_actions-woocommerce_page_wc-orders'] as $screen) {
            add_filter($screen, static fn (array $actions): array => $actions + ['mark_' . self::STATUS => 'Змінити статус на «' . self::LABEL . '»']);
        }
        add_filter('woocommerce_email_actions', static fn (array $actions): array => array_merge($actions, ['woocommerce_order_status_' . self::STATUS]));
        add_filter('woocommerce_email_classes', static function (array $emails): array {
            require_once __DIR__ . '/ShippedEmail.php';
            $emails['BabyKangaroo_Shipped'] = new ShippedEmail();
            return $emails;
        });
        add_action('wcus_shipping_label_created', [$this, 'labelCreated'], 10, 2);
        add_filter('babykangaroo_order_shipment', [$this, 'shipment'], 10, 2);
    }

    /** @param array<string, mixed>|null $label */
    public function labelCreated($label, $order): void
    {
        if (!$order instanceof \WC_Order || !is_array($label) || !$order->has_status(['processing', 'on-hold'])) {
            return;
        }
        $order->update_status(self::STATUS, sprintf('ТТН %s створено — замовлення в дорозі.', (string) ($label['tracking_number'] ?? '')));
    }

    /**
     * @param array{ttn: string, eta: string} $shipment
     * @return array{ttn: string, eta: string}
     */
    public function shipment(array $shipment, \WC_Order $order): array
    {
        if (!class_exists(ShippingLabelsRepository::class)) {
            return $shipment;
        }
        try {
            $label = (new ShippingLabelsRepository())->findByOrderId($order->get_id());
        } catch (\Throwable) {
            return $shipment; // the labels table exists only once the plugin is set up
        }
        if (!$label || empty($label['tracking_number'])) {
            return $shipment;
        }
        $eta = is_array($label['metadata'] ?? null) ? (string) ($label['metadata']['estimated_delivery_date'] ?? '') : '';
        return ['ttn' => (string) $label['tracking_number'], 'eta' => $eta];
    }

    public static function trackingUrl(string $ttn): string
    {
        return 'https://novaposhta.ua/tracking/?cargo_number=' . rawurlencode($ttn);
    }
}
