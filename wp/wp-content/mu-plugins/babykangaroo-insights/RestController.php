<?php
declare(strict_types=1);
namespace BabyKangaroo\Insights;

defined('ABSPATH') || exit;

/**
 * POST babykangaroo/v1/track: events from the storefront server, signed with the shared preview secret
 *   (HMAC-SHA256 of the raw body in X-BabyKangaroo-Signature). The visitor IP travels in the body only to
 *   apply the excluded-IP list; it is never stored.
 * POST babykangaroo/v1/bots: crawler and AI-agent visits recognised by the storefront proxy, signed the same way.
 * GET babykangaroo/v1/popular: public popularity lists (product IDs and counters) for the storefront.
 */
final class RestController
{
    private const SECRET_OPTION = 'babykangaroo_preview_secret';
    private const MAX_EVENTS = 10;

    public function __construct(private readonly Settings $settings, private readonly StatsRepository $stats, private readonly LiveVisitors $live, private readonly BotStats $bots)
    {
    }

    public function register(): void
    {
        add_action('rest_api_init', function (): void {
            register_rest_route('babykangaroo/v1', '/track', ['methods' => 'POST', 'callback' => [$this, 'track'], 'permission_callback' => [$this, 'signed']]);
            register_rest_route('babykangaroo/v1', '/bots', ['methods' => 'POST', 'callback' => [$this, 'bots'], 'permission_callback' => [$this, 'signed']]);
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
        if (!is_array($input) || !$this->settings->counting($ip)) {
            return new \WP_REST_Response(['recorded' => 0]);
        }
        $recorded = 0;
        foreach (array_slice((array) ($input['events'] ?? []), 0, self::MAX_EVENTS) as $event) {
            $recorded += is_array($event) && $this->record($event) ? 1 : 0;
        }
        return new \WP_REST_Response(['recorded' => $recorded]);
    }

    public function bots(\WP_REST_Request $request): \WP_REST_Response
    {
        $input = json_decode($request->get_body(), true);
        if (!is_array($input) || !$this->settings->get()['enabled']) {
            return new \WP_REST_Response(['recorded' => 0]);
        }
        return new \WP_REST_Response(['recorded' => $this->bots->record((array) ($input['visits'] ?? []))]);
    }

    /** @param array<string, mixed> $event */
    private function record(array $event): bool
    {
        $type = (string) ($event['type'] ?? '');
        if ($type === 'live') {
            return $this->live->touch((string) ($event['tab'] ?? ''), (string) ($event['path'] ?? ''));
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
            $this->stats->add($product, ['cart' => 1]);
            return true;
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
