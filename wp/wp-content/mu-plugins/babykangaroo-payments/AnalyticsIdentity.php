<?php
declare(strict_types=1);
namespace BabyKangaroo\Payments;

defined('ABSPATH') || exit;

/** Separate, service-signed identity lane. Never part of order views, payment actions or receipts. */
final class AnalyticsIdentity
{
    private const MAX_AGE = 60;
    private const PREFIX = 'bk_analytics_nonce_';
    private const CLEANUP = 'bk_analytics_nonce_cleanup';
    private const SWEEP_LIMIT = 32;

    public function __construct(private readonly OrderPayments $payments) {}

    public function register(): void
    {
        add_action('rest_api_init', function (): void {
            register_rest_route('babykangaroo/v1', '/payments/analytics-identity', [
                'methods' => 'POST', 'callback' => [$this, 'identity'], 'permission_callback' => [$this, 'validSignature'],
            ]);
        });
        add_action(self::CLEANUP, static function (string $option): void { self::clearExpired($option); });
        // Permission failures also receive private/no-store through the real REST HTTP dispatcher.
        add_filter('rest_post_dispatch', static function ($response, $server, $request) {
            if ($request->get_route() === '/babykangaroo/v1/payments/analytics-identity')
                $response->header('Cache-Control', 'private, no-store');
            return $response;
        }, 10, 3);
    }

    public function validSignature(\WP_REST_Request $request): bool
    {
        $secret = (string) get_option('babykangaroo_preview_secret', '');
        $time = (string) $request->get_header('x_babykangaroo_time');
        $signature = (string) $request->get_header('x_babykangaroo_signature');
        $body = $request->get_body();
        if ($secret === '' || !preg_match('/\A[0-9]{10}\z/D', $time) || abs(time() - (int)$time) > self::MAX_AGE
            || strlen($body) > 2000 || !preg_match('/\A[a-f0-9]{64}\z/D', $signature)) return false;
        return hash_equals(hash_hmac('sha256', 'analytics-identity.v1.' . $time . '.' . $body, $secret), $signature);
    }

    private function response(array $data, int $status = 200): \WP_REST_Response
    {
        $response = new \WP_REST_Response($data, $status);
        $response->header('Cache-Control', 'private, no-store');
        return $response;
    }

    public function identity(\WP_REST_Request $request): \WP_REST_Response
    {
        // Recheck signature in callback as well; JSON body (not URL or query params) is the signed authority.
        if (!$this->validSignature($request)) return $this->response([], 403);
        $input = json_decode($request->get_body(), true);
        if (!is_array($input) || count($input) !== 6 || ($input['marketing'] ?? null) !== true
            || !is_int($input['id'] ?? null) || $input['id'] < 1
            || !is_string($input['key'] ?? null) || !preg_match('/\Awc_order_[A-Za-z0-9]{6,40}\z/D', $input['key'])
            || !is_string($input['eventId'] ?? null) || strlen($input['eventId']) > 137
            || !in_array($input['lane'] ?? '', ['google', 'meta'], true)
            || !is_string($input['nonce'] ?? null) || !preg_match('/\A[a-f0-9]{32}\z/D', $input['nonce'])) return $this->response([], 400);
        $order = wc_get_order($input['id']);
        if (!$order instanceof \WC_Order || $order->get_id() !== $input['id'] || $order->get_type() !== 'shop_order'
            || !hash_equals($order->get_order_key(), $input['key'])
            || $input['eventId'] !== 'purchase-' . $order->get_order_number()
            || $order->has_status(['checkout-draft','draft','auto-draft','trash','refunded','failed','cancelled'])
            || $order->get_refunds() !== []) return $this->response([], 404);
        $view = $this->payments->view($order);
        if (($view['test'] ?? true) !== false || !in_array($view['outcome'] ?? '', ['paid','accepted','bank'], true)) return $this->response([], 404);
        // The unique option_name index is the atomic authority; WordPress add_option() is
        // not a reliable claim under MYSQLI_CLIENT_FOUND_ROWS. Never consult object cache.
        $claim = self::claim($input['nonce']);
        if ($claim !== 200) return $this->response([], $claim);
        $hashes = [];
        $email = strtolower(trim($order->get_billing_email()));
        if ($email !== '' && filter_var($email, FILTER_VALIDATE_EMAIL)) {
            if ($input['lane'] === 'google' && preg_match('/\A([^@]+)@(gmail\.com|googlemail\.com)\z/D', $email, $parts))
                $email = str_replace('.', '', $parts[1]) . '@' . $parts[2];
            $hashes['em'] = hash('sha256', $email);
        }
        $phone = preg_replace('/\D/', '', $order->get_billing_phone()) ?? '';
        if (strlen($phone) === 10 && str_starts_with($phone, '0')) $phone = '38' . $phone;
        if (preg_match('/\A[1-9][0-9]{7,14}\z/D', $phone)) $hashes['ph'] = hash('sha256', ($input['lane'] === 'google' ? '+' : '') . $phone);
        if ($input['lane'] === 'meta') {
            foreach (['fn' => $order->get_billing_first_name(), 'ln' => $order->get_billing_last_name()] as $key => $name) {
                $name = trim($name);
                // Do not guess Unicode lowercasing when the optional extension is unavailable.
                if ($name !== '' && function_exists('mb_strtolower')) $hashes[$key] = hash('sha256', mb_strtolower($name, 'UTF-8'));
            }
            $country = strtolower(trim($order->get_billing_country()));
            if (preg_match('/\A[a-z]{2}\z/D', $country)) $hashes['country'] = hash('sha256', $country);
        }
        return $this->response(['id' => $input['id'], 'eventId' => $input['eventId'], 'lane' => $input['lane'], 'hashes' => (object)$hashes]);
    }

    /** Invalidate only this nonautoload option and the negative cache; DB, not cache, is authoritative. */
    private static function clearCache(string $option): void
    {
        wp_cache_delete($option, 'options');
        wp_cache_delete('notoptions', 'options');
    }

    private static function validOption(string $option): bool
    {
        return (bool)preg_match('/\Abk_analytics_nonce_[a-f0-9]{64}\z/D', $option);
    }

    /** Cleanup is expiry-qualified. An early or stale cron invocation cannot release a valid nonce. */
    private static function clearExpired(string $option): void
    {
        if (!self::validOption($option)) return;
        global $wpdb;
        $wpdb->query($wpdb->prepare("DELETE FROM `$wpdb->options` WHERE option_name = %s AND option_value REGEXP '^[0-9]{10}$' AND CAST(option_value AS UNSIGNED) <= %d", $option, time()));
        self::clearCache($option);
    }

    /** Bounded repair for a lost/deferred per-claim cron event, only after authenticated traffic. */
    private static function sweepExpired(): void
    {
        global $wpdb;
        $prefix = $wpdb->esc_like(self::PREFIX) . '%';
        $expired = $wpdb->get_col($wpdb->prepare("SELECT option_name FROM `$wpdb->options` WHERE option_name LIKE %s AND option_value REGEXP '^[0-9]{10}$' AND CAST(option_value AS UNSIGNED) <= %d ORDER BY option_name LIMIT %d", $prefix, time(), self::SWEEP_LIMIT));
        foreach ((array)$expired as $option) if (is_string($option)) self::clearExpired($option);
    }

    private static function claim(string $nonce): int
    {
        global $wpdb;
        self::sweepExpired();
        $option = self::PREFIX . hash('sha256', $nonce);
        // At most 60+s future issuance plus 60s validity; retain for 180s.
        $expiry = time() + self::MAX_AGE * 3;
        $affected = $wpdb->query($wpdb->prepare("INSERT IGNORE INTO `$wpdb->options` (option_name, option_value, autoload) VALUES (%s, %s, 'off')", $option, (string)$expiry));
        if ($affected !== 1) return $affected === 0 ? 409 : 503;
        self::clearCache($option);
        if (wp_schedule_single_event($expiry, self::CLEANUP, [$option]) !== true) {
            // No hashes were issued. Roll back only our exact claim, not a later/foreign row.
            $wpdb->query($wpdb->prepare("DELETE FROM `$wpdb->options` WHERE option_name = %s AND option_value = %s", $option, (string)$expiry));
            self::clearCache($option);
            return 503;
        }
        return 200;
    }

}
