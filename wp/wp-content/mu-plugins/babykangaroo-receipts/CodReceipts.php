<?php
declare(strict_types=1);
namespace BabyKangaroo\Receipts;

defined('ABSPATH') || exit;

/**
 * Cash-on-delivery orders in «В дорозі» are checked with Nova Poshta every 15 minutes (WP-cron, run by the
 * panel's cron task). Once the buyer has picked up the parcel, the sale receipt is issued through Vchasno.Kasa
 * and the order becomes «Виконано». Failures are retried, except those that need a manual fix.
 */
final class CodReceipts
{
    public const GATEWAY = 'cod';
    private const HOOK = 'babykangaroo_cod_receipts';
    private const INTERVAL = 'babykangaroo_quarter_hour';
    private const SHIPPED = 'shipped';

    public function __construct(
        private readonly ReceiptIssuer $issuer,
        private readonly NovaPoshtaTracking $tracking,
        private readonly SaleReceipt $receipt,
    ) {
    }

    public function register(): void
    {
        add_filter('cron_schedules', static fn (array $schedules): array => $schedules + [self::INTERVAL => ['interval' => 15 * MINUTE_IN_SECONDS, 'display' => 'Кожні 15 хвилин']]);
        add_action('init', static function (): void {
            if (!wp_next_scheduled(self::HOOK)) {
                wp_schedule_event(time() + MINUTE_IN_SECONDS, self::INTERVAL, self::HOOK);
            }
        });
        add_action(self::HOOK, [$this, 'checkDeliveries']);
    }

    public function checkDeliveries(): void
    {
        if (!$this->issuer->ready() || !$this->tracking->ready()) {
            return;
        }
        $waybills = [];
        $orders = [];
        foreach (wc_get_orders(['payment_method' => self::GATEWAY, 'status' => [self::SHIPPED], 'limit' => 200]) as $order) {
            $ttn = $this->waybill($order);
            if ($ttn !== '' && !ReceiptIssuer::issued($order) && $order->get_meta(ReceiptIssuer::META_STOP) === '') {
                $waybills[$ttn] = (string) ($order->get_shipping_phone() ?: $order->get_billing_phone());
                $orders[$ttn] = $order;
            }
        }
        if ($waybills === []) {
            return;
        }
        try {
            $statuses = $this->tracking->statuses($waybills);
        } catch (\RuntimeException $error) {
            error_log('BabyKangaroo receipts: ' . $error->getMessage());
            return;
        }
        foreach ($statuses as $ttn => $status) {
            $order = $orders[$ttn] ?? null;
            if (!$order || !$status['received']) {
                continue;
            }
            if ($status['paid'] !== null && abs($status['paid'] - (float) $order->get_total()) >= 0.005) {
                $this->issuer->fail($order, sprintf('Нова пошта отримала %s грн замість %s грн — перевірте оплату й видайте чек вручну.', wc_format_decimal($status['paid'], 2), wc_format_decimal($order->get_total(), 2)), true);
                continue;
            }
            if ($this->issuer->issue($order, $this->receipt, sprintf('ТТН %s: %s', $ttn, $status['status'])) && $order->has_status(self::SHIPPED)) {
                $order->update_status('completed', 'Покупець отримав і оплатив замовлення.');
            }
        }
    }

    private function waybill(\WC_Order $order): string
    {
        $shipment = apply_filters('babykangaroo_order_shipment', ['ttn' => '', 'eta' => ''], $order);
        return is_array($shipment) ? preg_replace('/\D+/', '', (string) ($shipment['ttn'] ?? '')) : '';
    }
}
