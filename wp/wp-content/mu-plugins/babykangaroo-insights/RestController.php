<?php
declare(strict_types=1);
namespace BabyKangaroo\Insights;

defined('ABSPATH') || exit;

/**
 * POST babykangaroo/v1/track: events from the storefront server, signed with the shared preview secret
 *   (HMAC-SHA256 of the raw body in X-BabyKangaroo-Signature). The visitor IP travels in the body only to
 *   apply the excluded-IP list; it is never stored.
 * POST babykangaroo/v1/traffic: per-minute batches of verified/claimed/spoofed bot requests and blocked probes from
 *   the storefront proxy, signed the same way. Human visits and their sources arrive as /track events.
 * GET babykangaroo/v1/popular: public popularity lists (product IDs and counters) for the storefront.
 */
final class RestController
{
    private const SECRET_OPTION = 'babykangaroo_preview_secret';
    private const MAX_EVENTS = 10;
    private const MAX_BATCH = 400;

    public function __construct(private readonly Settings $settings, private readonly StatsRepository $stats, private readonly LiveVisitors $live, private readonly TrafficRepository $traffic, private readonly ProbeRepository $probes)
    {
    }

    public function register(): void
    {
        add_action('rest_api_init', function (): void {
            register_rest_route('babykangaroo/v1', '/track', ['methods' => 'POST', 'callback' => [$this, 'track'], 'permission_callback' => [$this, 'signed']]);
            register_rest_route('babykangaroo/v1', '/traffic', ['methods' => 'POST', 'callback' => [$this, 'trafficBatch'], 'permission_callback' => [$this, 'signed']]);
            register_rest_route('babykangaroo/v1', '/popular', ['methods' => 'GET', 'callback' => [$this, 'popular'], 'permission_callback' => '__return_true']);
        });
    }

    public function signed(\WP_REST_Request $request): bool
    {
        $secret = (string) get_option(self::SECRET_OPTION, '');
        $signature = (string) $request->get_header('x_babykangaroo_signature');
        return $secret !== '' && $signature !== '' && hash_equals(hash_hmac('sha256', $request->get_body(), $secret), $signature);
    }

    public function track(\WP_REST_Request $request): \WP_REST_Response
    {
        $input = json_decode($request->get_body(), true);
        $ip = is_array($input) ? (string) ($input['ip'] ?? '') : '';
        if (!is_array($input)) {
            return new \WP_REST_Response(['recorded' => 0], 400);
        }
        if (!$this->settings->counting($ip)) {
            return new \WP_REST_Response(['recorded' => 0, 'skipped' => true]);
        }
        $recorded = 0;
        foreach (array_slice((array) ($input['events'] ?? []), 0, self::MAX_EVENTS) as $event) {
            $recorded += is_array($event) && $this->record($event) ? 1 : 0;
        }
        return new \WP_REST_Response(['recorded' => $recorded]);
    }

    public function trafficBatch(\WP_REST_Request $request): \WP_REST_Response
    {
        $input = json_decode($request->get_body(), true);
        if (!is_array($input) || !$this->settings->get()['enabled']) {
            return new \WP_REST_Response(['recorded' => 0]);
        }
        $recorded = 0;
        foreach (array_slice((array) ($input['rows'] ?? []), 0, self::MAX_BATCH) as $row) {
            if (!is_array($row)) { continue; }
            $recorded += match ($row['kind'] ?? '') { 'bot' => $this->traffic->bot($row), 'probe' => $this->probes->record($row), default => false } ? 1 : 0;
        }
        return new \WP_REST_Response(['recorded' => $recorded]);
    }

    /** @param array<string, mixed> $event */
    private function record(array $event): bool
    {
        $type = (string) ($event['type'] ?? '');
        if ($type === 'live') {
            return $this->live->touch((string) ($event['tab'] ?? ''), (string) ($event['path'] ?? ''));
        }
        if ($type === 'visit') {
            return $this->traffic->human($event, 1, 0);
        }
        if ($type === 'search' || $type === 'search_click') {
            $this->stats->search((string) ($event['query'] ?? ''), (int) ($event['results'] ?? 0), $type === 'search_click');
            return true;
        }
        $product = (int) ($event['product'] ?? 0);
        // The cart adds a variation; statistics are kept per parent product.
        if ($product > 0 && get_post_type($product) === 'product_variation') {
            $product = (int) wp_get_post_parent_id($product);
        }
        if ($product < 1 || get_post_type($product) !== 'product') {
            return false;
        }
        if ($type === 'view') {
            $source = (string) ($event['source'] ?? '');
            $this->stats->add($product, ['views' => 1, 'direct' => $source === 'direct' ? 1 : 0, 'search' => $source === 'search' ? 1 : 0]);
            return true;
        }
        if ($type === 'cart') {
            $productRecorded = $this->stats->add($product, ['cart' => 1]);
            // Product and source counters are separate writes; acknowledge only if all required writes succeeded.
            $sourceRecorded = !isset($event['group']) || $this->traffic->human($event, 0, 1);
            return $productRecorded && $sourceRecorded;
        }
        return false;
    }

    public function popular(\WP_REST_Request $request): \WP_REST_Response
    {
        $limit = max(1, min(48, (int) ($request->get_param('limit') ?: 12)));
        $days = $this->settings->get()['window_days'];
        $response = new \WP_REST_Response([
            'days' => $days,
            'score' => $this->ids($this->stats->top($days, 'score', $limit)),
            'views' => $this->ids($this->stats->top($days, 'views', $limit)),
            'direct' => $this->ids($this->stats->top($days, 'direct', $limit)),
            'search' => $this->ids($this->stats->top($days, 'search', $limit)),
            'queries' => array_column($this->stats->searches($days, min(10, $limit)), 'query'),
        ]);
        $response->header('Cache-Control', 'public, max-age=600');
        return $response;
    }

    /** @param list<array<string, float|int>> $rows */
    private function ids(array $rows): array
    {
        return array_map(static fn (array $row): int => (int) $row['id'], $rows);
    }
}
