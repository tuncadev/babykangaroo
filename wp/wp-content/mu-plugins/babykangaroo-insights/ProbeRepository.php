<?php
declare(strict_types=1);
namespace BabyKangaroo\Insights;

defined('ABSPATH') || exit;

/** Counts of secret-hunting requests the storefront blocked, per pattern, path and claimed bot. No addresses are kept. */
final class ProbeRepository
{
    public function record(array $row): bool
    {
        global $wpdb;
        $pattern = (string) ($row['pattern'] ?? '');
        $hits = max(0, min(100000, (int) ($row['hits'] ?? 0)));
        if (!isset(Sources::PROBES[$pattern]) || $hits < 1) {
            return false;
        }
        $claimed = substr(preg_replace('/[^A-Za-z0-9 ._-]/', '', (string) ($row['claimed'] ?? '')) ?? '', 0, 40);
        $wpdb->query($wpdb->prepare(
            'INSERT INTO ' . Schema::probes() . ' (day, pattern, path, claimed, hits) VALUES (%s, %s, %s, %s, %d) ON DUPLICATE KEY UPDATE hits = hits + VALUES(hits)',
            StatsRepository::today(), $pattern, Sources::path($row['path'] ?? '/'), $claimed, $hits
        ));
        return true;
    }

    private function where(Filters $filters): string
    {
        global $wpdb;
        $sql = $wpdb->prepare(' WHERE day BETWEEN %s AND %s', $filters->from, $filters->to);
        if ($filters->get('pattern') !== '') { $sql .= $wpdb->prepare(' AND pattern = %s', $filters->get('pattern')); }
        if ($filters->get('landing') !== '') { $sql .= $wpdb->prepare(' AND path LIKE %s', '%' . $wpdb->esc_like($filters->get('landing')) . '%'); }
        return $sql;
    }

    /** @return array<string, int> pattern => hits */
    public function byPattern(Filters $filters): array
    {
        global $wpdb;
        $rows = $wpdb->get_results('SELECT pattern, SUM(hits) AS hits FROM ' . Schema::probes() . $this->where($filters) . ' GROUP BY pattern ORDER BY hits DESC', ARRAY_A) ?: [];
        return array_map('intval', array_column($rows, 'hits', 'pattern'));
    }

    /** @return array<string, int> day => hits */
    public function daily(Filters $filters): array
    {
        global $wpdb;
        $series = array_fill_keys($filters->dayList(), 0);
        foreach ($wpdb->get_results('SELECT day, SUM(hits) AS hits FROM ' . Schema::probes() . $this->where($filters) . ' GROUP BY day', ARRAY_A) ?: [] as $row) { $series[$row['day']] = (int) $row['hits']; }
        return $series;
    }

    /** @return list<array{pattern: string, path: string, claimed: string, hits: int, first: string, last: string}> */
    public function rows(Filters $filters, int $limit = 500): array
    {
        global $wpdb;
        $rows = $wpdb->get_results('SELECT pattern, path, claimed, SUM(hits) AS hits, MIN(day) AS first, MAX(day) AS last FROM ' . Schema::probes() . $this->where($filters) . ' GROUP BY pattern, path, claimed ORDER BY hits DESC LIMIT ' . (int) $limit, ARRAY_A) ?: [];
        return array_map(static fn (array $row): array => ['pattern' => (string) $row['pattern'], 'path' => (string) $row['path'], 'claimed' => (string) $row['claimed'], 'hits' => (int) $row['hits'], 'first' => (string) $row['first'], 'last' => (string) $row['last']], $rows);
    }

    public function prune(int $days): void
    {
        global $wpdb;
        $wpdb->query($wpdb->prepare('DELETE FROM ' . Schema::probes() . ' WHERE day < %s', wp_date('Y-m-d', strtotime('-' . max(1, $days) . ' days'))));
    }
}
