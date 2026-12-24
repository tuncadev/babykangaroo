<?php
declare(strict_types=1);
namespace BabyKangaroo\Insights;

defined('ABSPATH') || exit;

/**
 * Which traffic source an order came from, without cookies of our own: the storefront sends the visit's classified
 * source (`bk_source`) with the first add-to-cart; it is kept on the WooCommerce cart session (the cart token the
 * shop needs anyway) and copied to the order at checkout. The order also gets WooCommerce's own attribution fields,
 * so the native «Origin» column and order box show it.
 */
final class OrderAttribution
{
    private const SESSION = 'bk_source';
    private const EXCLUDED = ['cancelled', 'failed', 'refunded', 'checkout-draft', 'trash'];

    public function register(): void
    {
        add_filter('woocommerce_store_api_add_to_cart_data', [$this, 'remember'], 20, 2);
        add_action('woocommerce_store_api_checkout_order_processed', [$this, 'attach'], 5);
    }

    /** First source of this cart session wins. */
    public function remember(array $data, \WP_REST_Request $request): array
    {
        $source = $this->clean($request->get_param('bk_source'));
        if ($source && function_exists('WC') && WC()->session && !WC()->session->get(self::SESSION)) {
            WC()->session->set(self::SESSION, $source);
        }
        return $data;
    }

    public function attach(mixed $order): void
    {
        if (!$order instanceof \WC_Order || $order->get_meta('_bk_source') || !function_exists('WC') || !WC()->session) {
            return;
        }
        $source = $this->clean(WC()->session->get(self::SESSION));
        if (!$source) {
            return;
        }
        $storefront = untrailingslashit((string) (get_option('babykangaroo_settings')['frontend_url'] ?? home_url()));
        $type = match ($source['group']) { 'direct' => 'typein', 'search' => 'organic', 'campaign', 'ads', 'email' => 'utm', default => 'referral' };
        $meta = [
            '_bk_source_group' => $source['group'], '_bk_source' => $source['source'], '_bk_campaign' => $source['campaign'],
            '_bk_content' => $source['content'], '_bk_landing' => $source['landing'], '_bk_device' => $source['device'],
            '_wc_order_attribution_source_type' => $type, '_wc_order_attribution_utm_source' => Sources::nativeOrderSourceLabel($source['source']),
            '_wc_order_attribution_utm_medium' => Sources::nativeOrderGroupLabel($source['group']), '_wc_order_attribution_utm_campaign' => $source['campaign'], '_wc_order_attribution_utm_content' => $source['content'],
            '_wc_order_attribution_session_entry' => $storefront . $source['landing'], '_wc_order_attribution_device_type' => ucfirst($source['device']),
        ];
        foreach ($meta as $key => $value) {
            if ($value !== '') { $order->update_meta_data($key, $value); }
        }
        $order->save_meta_data();
        WC()->session->set(self::SESSION, null);
    }

    /** @return array{group: string, source: string, campaign: string, landing: string, device: string}|null */
    private function clean(mixed $value): ?array
    {
        if (!is_array($value)) {
            return null;
        }
        $group = (string) ($value['group'] ?? '');
        $device = (string) ($value['device'] ?? '');
        $source = Sources::slug($value['source'] ?? '', 40);
        if (!isset(Sources::GROUPS[$group]) || !isset(Sources::DEVICES[$device]) || $source === '') {
            return null;
        }
        return ['group' => $group, 'source' => $source, 'campaign' => Sources::slug($value['campaign'] ?? '', 60), 'content' => Sources::slug($value['content'] ?? '', 60), 'landing' => Sources::path($value['landing'] ?? '/'), 'device' => $device];
    }

    /**
     * Orders in the range (cancelled, failed, refunded and drafts left out) with their source.
     * @return list<array{id: int, number: string, date: string, status: string, total: float, paid: bool, group: string, source: string, campaign: string, landing: string, device: string, edit: string}>
     */
    public function orders(Filters $filters): array
    {
        if (!function_exists('wc_get_orders')) {
            return [];
        }
        $statuses = array_values(array_filter(array_map(static fn (string $status): string => substr($status, 3), array_keys(wc_get_order_statuses())), static fn (string $status): bool => !in_array($status, self::EXCLUDED, true)));
        $orders = wc_get_orders(['limit' => -1, 'type' => 'shop_order', 'status' => $statuses, 'date_created' => $filters->from . '...' . $filters->to, 'orderby' => 'date', 'order' => 'DESC']);
        $rows = [];
        foreach ($orders as $order) {
            if (!$order instanceof \WC_Order) { continue; }
            $row = [
                'id' => $order->get_id(), 'number' => (string) $order->get_order_number(),
                'date' => $order->get_date_created() ? $order->get_date_created()->date_i18n('Y-m-d H:i') : '',
                'status' => wc_get_order_status_name($order->get_status()), 'total' => (float) $order->get_total(), 'paid' => $order->is_paid(),
                'group' => (string) ($order->get_meta('_bk_source_group') ?: 'unknown'), 'source' => (string) ($order->get_meta('_bk_source') ?: 'unknown'),
                'campaign' => (string) $order->get_meta('_bk_campaign'), 'content' => (string) $order->get_meta('_bk_content'), 'landing' => (string) $order->get_meta('_bk_landing'),
                'device' => (string) $order->get_meta('_bk_device'), 'edit' => $order->get_edit_order_url(),
            ];
            if ($this->matches($row, $filters)) { $rows[] = $row; }
        }
        return $rows;
    }

    private function matches(array $row, Filters $filters): bool
    {
        foreach (['group', 'source', 'device', 'campaign', 'content'] as $key) {
            if ($filters->get($key) !== '' && $row[$key] !== $filters->get($key)) { return false; }
        }
        return $filters->get('landing') === '' || str_contains($row['landing'], $filters->get('landing'));
    }

    /** Key of a post row: source, campaign and content together (the «Пости» funnel joins visits and orders on it). */
    public static function postKey(string $source, string $campaign, string $content): string
    {
        return $source . '|' . $campaign . '|' . $content;
    }

    /** @return array<string, array{orders: int, revenue: float, paid: int, paidRevenue: float}> keyed by the given row field (source, group, campaign, content, landing, device, day, post) */
    public function totalsBy(Filters $filters, string $field): array
    {
        $totals = [];
        foreach ($this->orders($filters) as $row) {
            $key = match ($field) { 'day' => substr($row['date'], 0, 10), 'post' => self::postKey($row['source'], $row['campaign'], $row['content']), default => (string) ($row[$field] ?? '') };
            $totals[$key] ??= ['orders' => 0, 'revenue' => 0.0, 'paid' => 0, 'paidRevenue' => 0.0];
            $totals[$key]['orders']++;
            $totals[$key]['revenue'] += $row['total'];
            $totals[$key]['paid'] += $row['paid'] ? 1 : 0;
            $totals[$key]['paidRevenue'] += $row['paid'] ? $row['total'] : 0.0;
        }
        return $totals;
    }
}
