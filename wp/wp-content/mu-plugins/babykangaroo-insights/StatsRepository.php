<?php
declare(strict_types=1);
namespace BabyKangaroo\Insights;

defined('ABSPATH') || exit;

/**
 * Daily aggregate counters. Popularity score (owner decision 2026-10-15): a view counts 1, add to cart 2,
 * checkout 3 and online payment 4; each day's score halves every 14 days, so recent interest weighs more.
 */
final class StatsRepository
{
    public const FIELDS = ['views', 'direct', 'search', 'cart', 'checkout', 'paid'];
    private const SCORE = '(s.views + 2 * s.cart + 3 * s.checkout + 4 * s.paid) * POW(0.5, DATEDIFF(%s, s.day) / 14)';

    /** @param array<string, int> $counts field => amount */
    public function add(int $productId, array $counts): bool
    {
        global $wpdb;
        $counts = array_intersect_key(array_map('intval', $counts), array_flip(self::FIELDS));
        $counts = array_filter($counts, static fn (int $value): bool => $value > 0);
        if ($productId < 1 || !$counts) {
            return false;
        }
        $columns = implode(', ', array_keys($counts));
        $values = implode(', ', array_fill(0, count($counts), '%d'));
        $updates = implode(', ', array_map(static fn (string $field): string => "$field = $field + VALUES($field)", array_keys($counts)));
        return $wpdb->query($wpdb->prepare(
            'INSERT INTO ' . Schema::products() . " (day, product_id, $columns) VALUES (%s, %d, $values) ON DUPLICATE KEY UPDATE $updates",
            self::today(), $productId, ...array_values($counts)
        )) !== false;
    }

    public function search(string $query, int $results, bool $clicked): void
    {
        global $wpdb;
        $query = self::normalizeQuery($query);
        if (mb_strlen($query) < 2) {
            return;
        }
        $wpdb->query($wpdb->prepare(
            'INSERT INTO ' . Schema::searches() . ' (day, query, searches, clicks, results) VALUES (%s, %s, %d, %d, %d)
             ON DUPLICATE KEY UPDATE searches = searches + VALUES(searches), clicks = clicks + VALUES(clicks), results = VALUES(results)',
            self::today(), $query, $clicked ? 0 : 1, $clicked ? 1 : 0, max(0, $results)
        ));
    }

    public static function normalizeQuery(string $query): string
    {
        $query = mb_strtolower(trim(preg_replace('/\s+/u', ' ', wp_strip_all_tags($query)) ?? ''));
        return mb_substr($query, 0, 80);
    }

    /**
     * @param 'score'|'views'|'direct'|'search'|'cart'|'checkout'|'paid' $order
     * @return list<array<string, float|int>>
     */
    public function top(int $days, string $order = 'score', int $limit = 12): array
    {
        global $wpdb;
        $order = in_array($order, [...self::FIELDS, 'score'], true) ? $order : 'score';
        $sums = implode(', ', array_map(static fn (string $field): string => "SUM(s.$field) AS $field", self::FIELDS));
        $rows = $wpdb->get_results($wpdb->prepare(
            "SELECT s.product_id, $sums, ROUND(SUM(" . self::SCORE . "), 2) AS score
             FROM " . Schema::products() . " s INNER JOIN {$wpdb->posts} p ON p.ID = s.product_id AND p.post_status = 'publish'
             WHERE s.day >= %s
             GROUP BY s.product_id HAVING $order > 0 ORDER BY $order DESC, score DESC LIMIT %d",
            self::today(), self::since($days), max(1, min(100, $limit))
        ), ARRAY_A) ?: [];
        return array_map(static function (array $row): array {
            $result = ['id' => (int) $row['product_id'], 'score' => (float) $row['score']];
            foreach (self::FIELDS as $field) {
                $result[$field] = (int) $row[$field];
            }
            return $result;
        }, $rows);
    }

    /** @return array<string, int> */
    public function totals(int $days): array
    {
        global $wpdb;
        $sums = implode(', ', array_map(static fn (string $field): string => "COALESCE(SUM($field), 0) AS $field", self::FIELDS));
        $row = $wpdb->get_row($wpdb->prepare("SELECT $sums FROM " . Schema::products() . ' WHERE day >= %s', self::since($days)), ARRAY_A) ?: [];
        $searches = (int) $wpdb->get_var($wpdb->prepare('SELECT COALESCE(SUM(searches), 0) FROM ' . Schema::searches() . ' WHERE day >= %s', self::since($days)));
        return array_map('intval', $row) + ['searches' => $searches];
    }

    /** @return array<string, array{views: int, cart: int}> day => counts, oldest first, gaps filled */
    public function daily(int $days): array
    {
        global $wpdb;
        $rows = $wpdb->get_results($wpdb->prepare(
            'SELECT day, SUM(views) AS views, SUM(cart) AS cart FROM ' . Schema::products() . ' WHERE day >= %s GROUP BY day',
            self::since($days)
        ), OBJECT_K) ?: [];
        $series = [];
        for ($offset = $days - 1; $offset >= 0; $offset--) {
            $day = wp_date('Y-m-d', time() - $offset * DAY_IN_SECONDS);
            $series[$day] = ['views' => (int) ($rows[$day]->views ?? 0), 'cart' => (int) ($rows[$day]->cart ?? 0)];
        }
        return $series;
    }

    /** @return list<array{query: string, searches: int, clicks: int, results: int}> */
    public function searches(int $days, int $limit = 10, bool $withoutResults = false): array
    {
        global $wpdb;
        $having = $withoutResults ? 'HAVING MAX(results) = 0' : 'HAVING MAX(results) > 0';
        $rows = $wpdb->get_results($wpdb->prepare(
            'SELECT query, SUM(searches) AS searches, SUM(clicks) AS clicks, MAX(results) AS results FROM ' . Schema::searches() . "
             WHERE day >= %s GROUP BY query $having ORDER BY SUM(searches) + SUM(clicks) DESC LIMIT %d",
            self::since($days), max(1, min(50, $limit))
        ), ARRAY_A) ?: [];
        return array_map(static fn (array $row): array => ['query' => (string) $row['query'], 'searches' => (int) $row['searches'], 'clicks' => (int) $row['clicks'], 'results' => (int) $row['results']], $rows);
    }

    public static function today(): string
    {
        return wp_date('Y-m-d');
    }

    /** First day of a window of $days days ending today (store timezone). */
    private static function since(int $days): string
    {
        return wp_date('Y-m-d', time() - (max(1, $days) - 1) * DAY_IN_SECONDS);
    }

    public function purge(): void
    {
        global $wpdb;
        $wpdb->query('TRUNCATE TABLE ' . Schema::products());
        $wpdb->query('TRUNCATE TABLE ' . Schema::searches());
        $wpdb->query('TRUNCATE TABLE ' . Schema::traffic());
        $wpdb->query('TRUNCATE TABLE ' . Schema::probes());
    }
}
