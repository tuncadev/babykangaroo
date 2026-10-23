<?php
declare(strict_types=1);
namespace BabyKangaroo\Receipts;

defined('ABSPATH') || exit;

/**
 * Cash-on-delivery orders in «В дорозі» are checked with Nova Poshta every 15 minutes (WP-cron, run by the
 * panel's cron task). Once the buyer has picked up the parcel, the sale receipt is issued through Vchasno.Kasa,
 * stored on the order and the order becomes «Виконано». The same can be done by hand from the order actions.
 * Failures are noted on the order once and retried, except those Vchasno.Kasa says need a manual fix.
 */
final class CodReceipts
{
    private const HOOK = 'babykangaroo_cod_receipts';
    private const INTERVAL = 'babykangaroo_quarter_hour';
    private const ACTION = 'bk_vchasno_receipt';
    private const GATEWAY = 'cod';
    private const SHIPPED = 'shipped';
    public const META_RECEIPT = '_bk_fiscal_receipt';
    private const META_ERROR = '_bk_fiscal_error';
    private const META_STOP = '_bk_fiscal_stop';

    public function __construct(
        private readonly VchasnoKasa $kasa,
        private readonly NovaPoshtaTracking $tracking,
        private readonly CodReceipt $receipt,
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
        add_filter('woocommerce_order_actions', [$this, 'orderActions'], 10, 2);
        add_action('woocommerce_order_action_' . self::ACTION, function (\WC_Order $order): void {
            $order->delete_meta_data(self::META_STOP); // a manual issue overrides an earlier stop
            $this->issue($order, 'вручну');
        });
    }

    public function checkDeliveries(): void
    {
        if (!$this->kasa->ready() || !$this->tracking->ready()) {
            return;
        }
        $waybills = [];
        $orders = [];
        foreach (wc_get_orders(['payment_method' => self::GATEWAY, 'status' => [self::SHIPPED], 'limit' => 200]) as $order) {
            $ttn = $this->waybill($order);
            if ($ttn !== '' && $order->get_meta(self::META_RECEIPT) === '' && $order->get_meta(self::META_STOP) === '') {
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
                $this->fail($order, sprintf('Нова пошта отримала %s грн замість %s грн — перевірте оплату й видайте чек вручну.', wc_format_decimal($status['paid'], 2), wc_format_decimal($order->get_total(), 2)), true);
                continue;
            }
            $this->issue($order, sprintf('ТТН %s: %s', $ttn, $status['status']));
        }
    }

    /** @param array<string, string> $actions */
    public function orderActions(array $actions, $order = null): array
    {
        if ($order instanceof \WC_Order && $order->get_payment_method() === self::GATEWAY && $order->get_meta(self::META_RECEIPT) === '' && $this->kasa->ready()) {
            $actions[self::ACTION] = 'Видати фіскальний чек (Вчасно.Каса)';
        }
        return $actions;
    }

    private function issue(\WC_Order $order, string $reason): void
    {
        if ($order->get_meta(self::META_RECEIPT) !== '') {
            return;
        }
        $task = $this->receipt->task($order);
        if ($task === null) {
            $this->fail($order, 'рядки чека не збігаються з сумою замовлення — видайте чек вручну у Вчасно.Каса.', true);
            return;
        }
        try {
            $response = $this->kasa->execute($task);
        } catch (\RuntimeException $error) {
            $this->fail($order, 'сервіс недоступний (' . $error->getMessage() . '), повторимо пізніше.', false);
            return;
        }
        $info = (array) ($response['info'] ?? []);
        if ((int) ($response['res'] ?? -1) !== 0 || empty($info['doccode'])) {
            $stop = (int) ($response['res_action'] ?? 0) === 3;
            $this->fail($order, sprintf('помилка %s: %s%s', (string) ($response['res'] ?? '?'), (string) ($response['errortxt'] ?? ''), $stop ? ' — потрібне ручне виправлення.' : ', повторимо пізніше.'), $stop);
            return;
        }
        $order->update_meta_data(self::META_RECEIPT, (string) $info['doccode']);
        $order->delete_meta_data(self::META_ERROR);
        $order->add_order_note(sprintf('Вчасно.Каса: фіскальний чек %s видано (%s). %s', (string) $info['doccode'], $reason, (string) ($info['qr'] ?? '')));
        $order->save();
        if ($order->has_status(self::SHIPPED)) {
            $order->update_status('completed', 'Покупець отримав і оплатив замовлення.');
        }
    }

    private function fail(\WC_Order $order, string $message, bool $stop): void
    {
        if ($stop) {
            $order->update_meta_data(self::META_STOP, '1');
        }
        // One note per distinct problem, not one every 15 minutes.
        if ($order->get_meta(self::META_ERROR) !== $message) {
            $order->update_meta_data(self::META_ERROR, $message);
            $order->add_order_note('Вчасно.Каса: ' . $message);
        }
        $order->save();
    }

    private function waybill(\WC_Order $order): string
    {
        $shipment = apply_filters('babykangaroo_order_shipment', ['ttn' => '', 'eta' => ''], $order);
        return is_array($shipment) ? preg_replace('/\D+/', '', (string) ($shipment['ttn'] ?? '')) : '';
    }
}
