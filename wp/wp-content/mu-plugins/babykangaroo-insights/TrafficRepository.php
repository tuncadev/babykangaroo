<?php
declare(strict_types=1);
namespace BabyKangaroo\Insights;

defined('ABSPATH') || exit;

/**
 * Daily traffic counters: human visits by source (from the storefront's visit beacon) and verified/claimed/spoofed
 * bot requests per page (from the storefront proxy). Rows hold counts only; nothing identifies a visitor.
 */
final class TrafficRepository
{
    public const BY = ['source' => 'Джерело', 'group' => 'Група', 'campaign' => 'Кампанія', 'content' => 'Пост / варіант', 'landing' => 'Сторінка входу', 'device' => 'Пристрій', 'day' => 'День'];
    private const COLUMN = ['source' => 'source', 'group' => 'grp', 'campaign' => 'campaign', 'content' => 'content', 'landing' => 'path', 'device' => 'device', 'day' => 'day'];

    /** A human visit (hits) or add-to-cart (carts) of a validated source. */
    public function human(array $source, int $hits, int $carts): bool
    {
        $group = (string) ($source['group'] ?? '');
        $name = Sources::slug($source['source'] ?? '', 40);
        $device = (string) ($source['device'] ?? '');
        if (!isset(Sources::GROUPS[$group]) || $name === '' || !isset(Sources::DEVICES[$device])) {
            return false;
        }
        $this->upsert('human', $group, $name, '', Sources::slug($source['campaign'] ?? '', 60), Sources::slug($source['content'] ?? '', 60), Sources::path($source['landing'] ?? '/'), $device, $hits, $carts);
        return true;
    }

    /** Bot rows from the storefront proxy batch: {group, source, status, path, hits}. */
    public function bot(array $row): bool
    {
        $group = (string) ($row['group'] ?? '');
        $status = (string) ($row['status'] ?? '');
        $name = substr(preg_replace('/[^A-Za-z0-9 ._-]/', '', (string) ($row['source'] ?? '')) ?? '', 0, 40);
        $hits = max(0, min(100000, (int) ($row['hits'] ?? 0)));
        if (!isset(Sources::BOT_GROUPS[$group]) || !isset(Sources::STATUSES[$status]) || $name === '' || $hits < 1) {
            return false;
        }
        $this->upsert('bot', $group, $name, $status, '', '', Sources::path($row['path'] ?? '/'), '', $hits, 0);
        return true;
    }

    private function upsert(string $kind, string $group, string $source, string $status, string $campaign, string $content, string $path, string $device, int $hits, int $carts): void
    {
        global $wpdb;
        $wpdb->query($wpdb->prepare(
            'INSERT INTO ' . Schema::traffic() . ' (day, kind, grp, source, status, campaign, content, path, device, hits, carts) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %d, %d)
             ON DUPLICATE KEY UPDATE hits = hits + VALUES(hits), carts = carts + VALUES(carts), grp = VALUES(grp)',
            StatsRepository::today(), $kind, $group, $source, $status, $campaign, $content, $path, $device, $hits, $carts
        ));
    }

    /** WHERE clause for a kind, the date range and the dimension filters that apply to it. */
    private function where(string $kind, Filters $filters): string
    {
        global $wpdb;
        $sql = $wpdb->prepare(' WHERE kind = %s AND day BETWEEN %s AND %s', $kind, $filters->from, $filters->to);
        $map = $kind === 'human'
            ? ['group' => 'grp', 'source' => 'source', 'device' => 'device', 'campaign' => 'campaign', 'content' => 'content']
            : ['botgroup' => 'grp', 'source' => 'source', 'status' => 'status'];
        foreach ($map as $key => $column) {
            if ($filters->get($key) !== '') { $sql .= $wpdb->prepare(" AND $column = %s", $filters->get($key)); }
        }
        if ($filters->get('landing') !== '') { $sql .= $wpdb->prepare(' AND path LIKE %s', '%' . $wpdb->esc_like($filters->get('landing')) . '%'); }
        return $sql;
    }

    /** @return array{hits: int, carts: int} */
    public function totals(string $kind, Filters $filters, string $extra = ''): array
    {
        global $wpdb;
        $row = $wpdb->get_row('SELECT COALESCE(SUM(hits), 0) AS hits, COALESCE(SUM(carts), 0) AS carts FROM ' . Schema::traffic() . $this->where($kind, $filters) . $extra, ARRAY_A) ?: [];
        return ['hits' => (int) ($row['hits'] ?? 0), 'carts' => (int) ($row['carts'] ?? 0)];
    }

    /** @return array<string, int> sum of hits per value of $column (grp, source, status, device) */
    public function split(string $kind, Filters $filters, string $column): array
    {
        global $wpdb;
        $column = in_array($column, ['grp', 'source', 'status', 'device'], true) ? $column : 'grp';
        $rows = $wpdb->get_results('SELECT ' . $column . ' AS k, SUM(hits) AS hits FROM ' . Schema::traffic() . $this->where($kind, $filters) . ' GROUP BY ' . $column . ' ORDER BY hits DESC', ARRAY_A) ?: [];
        return array_column(array_map(static fn (array $row): array => ['k' => (string) $row['k'], 'hits' => (int) $row['hits']], $rows), 'hits', 'k');
    }

    /** @return array<string, array<string, int>> day => [series key => hits] for the range */
    public function daily(string $kind, Filters $filters, string $column = 'grp'): array
    {
        global $wpdb;
        $column = in_array($column, ['grp', 'status'], true) ? $column : 'grp';
        $series = array_fill_keys($filters->dayList(), []);
        $rows = $wpdb->get_results('SELECT day, ' . $column . ' AS k, SUM(hits) AS hits FROM ' . Schema::traffic() . $this->where($kind, $filters) . ' GROUP BY day, ' . $column, ARRAY_A) ?: [];
        foreach ($rows as $row) { $series[$row['day']][(string) $row['k']] = (int) $row['hits']; }
        return $series;
    }

    /**
     * Human visits grouped by one dimension.
     * @return list<array{key: string, group: string, source: string, hits: int, carts: int, mobile: int, sources: int}>
     */
    public function humans(Filters $filters, string $by, int $limit = 500): array
    {
        global $wpdb;
        $column = self::COLUMN[$by] ?? 'source';
        $rows = $wpdb->get_results('SELECT ' . $column . ' AS k, MAX(grp) AS grp, MAX(source) AS src, SUM(hits) AS hits, SUM(carts) AS carts, SUM(CASE WHEN device <> \'desktop\' THEN hits ELSE 0 END) AS mobile, COUNT(DISTINCT source) AS sources
             FROM ' . Schema::traffic() . $this->where('human', $filters) . ' GROUP BY ' . $column . ' ORDER BY ' . ($by === 'day' ? 'k DESC' : 'hits DESC') . ' LIMIT ' . (int) $limit, ARRAY_A) ?: [];
        return array_map(static fn (array $row): array => ['key' => (string) $row['k'], 'group' => (string) $row['grp'], 'source' => (string) $row['src'], 'hits' => (int) $row['hits'], 'carts' => (int) $row['carts'], 'mobile' => (int) $row['mobile'], 'sources' => (int) $row['sources']], $rows);
    }

    /**
     * Human visits and add-to-carts per post: source × campaign × content (utm_content), for the «Пости» funnel.
     * @return list<array{source: string, group: string, campaign: string, content: string, hits: int, carts: int, mobile: int}>
     */
    public function posts(Filters $filters, int $limit = 500): array
    {
        global $wpdb;
        $rows = $wpdb->get_results('SELECT source, MAX(grp) AS grp, campaign, content, SUM(hits) AS hits, SUM(carts) AS carts, SUM(CASE WHEN device <> \'desktop\' THEN hits ELSE 0 END) AS mobile
             FROM ' . Schema::traffic() . $this->where('human', $filters) . ' GROUP BY source, campaign, content ORDER BY hits DESC LIMIT ' . (int) $limit, ARRAY_A) ?: [];
        return array_map(static fn (array $row): array => ['source' => (string) $row['source'], 'group' => (string) $row['grp'], 'campaign' => (string) $row['campaign'], 'content' => (string) $row['content'], 'hits' => (int) $row['hits'], 'carts' => (int) $row['carts'], 'mobile' => (int) $row['mobile']], $rows);
    }

    /** @return array<string, array<string, int>> landing page => [group => hits] plus '_carts' */
    public function landingMatrix(Filters $filters, int $limit = 200): array
    {
        global $wpdb;
        $pages = $wpdb->get_col('SELECT path FROM ' . Schema::traffic() . $this->where('human', $filters) . ' GROUP BY path ORDER BY SUM(hits) DESC LIMIT ' . (int) $limit) ?: [];
        if (!$pages) { return []; }
        $in = implode(', ', array_map(static fn (string $page): string => "'" . esc_sql($page) . "'", $pages));
        $rows = $wpdb->get_results('SELECT path, grp, SUM(hits) AS hits, SUM(carts) AS carts FROM ' . Schema::traffic() . $this->where('human', $filters) . " AND path IN ($in) GROUP BY path, grp", ARRAY_A) ?: [];
        $matrix = array_fill_keys($pages, ['_carts' => 0]);
        foreach ($rows as $row) {
            $matrix[$row['path']][$row['grp']] = (int) $row['hits'];
            $matrix[$row['path']]['_carts'] += (int) $row['carts'];
        }
        return $matrix;
    }

    /** @return list<array{bot: string, group: string, status: string, path: string, hits: int, pages: int, first: string, last: string}> */
    public function bots(Filters $filters, bool $byPath = false): array
    {
        global $wpdb;
        $pathColumn = $byPath ? 'path' : "'' AS path";
        $groupBy = $byPath ? 'source, status, path' : 'source, status';
        $rows = $wpdb->get_results('SELECT source, MAX(grp) AS grp, status, ' . $pathColumn . ', SUM(hits) AS hits, COUNT(DISTINCT path) AS pages, MIN(day) AS first, MAX(day) AS last FROM ' . Schema::traffic() . $this->where('bot', $filters) . ' GROUP BY ' . $groupBy . ' ORDER BY hits DESC, source, status, path', ARRAY_A) ?: [];
        return array_map(static fn (array $row): array => ['bot' => (string) $row['source'], 'group' => (string) $row['grp'], 'status' => (string) $row['status'], 'path' => (string) $row['path'], 'hits' => (int) $row['hits'], 'pages' => (int) $row['pages'], 'first' => (string) $row['first'], 'last' => (string) $row['last']], $rows);
    }

    /** @return list<array{path: string, total: int, ai: int, search: int, other: int, bots: int}> verified/claimed requests per page */
    public function botPages(Filters $filters, int $limit = 200): array
    {
        global $wpdb;
        $rows = $wpdb->get_results(
            'SELECT path, SUM(hits) AS total, SUM(CASE WHEN grp IN (\'ai-search\', \'ai-training\') THEN hits ELSE 0 END) AS ai, SUM(CASE WHEN grp = \'search\' THEN hits ELSE 0 END) AS search, COUNT(DISTINCT source) AS bots
             FROM ' . Schema::traffic() . $this->where('bot', $filters) . " AND status <> 'spoofed' GROUP BY path ORDER BY total DESC LIMIT " . (int) $limit,
            ARRAY_A
        ) ?: [];
        return array_map(static fn (array $row): array => ['path' => (string) $row['path'], 'total' => (int) $row['total'], 'ai' => (int) $row['ai'], 'search' => (int) $row['search'], 'other' => (int) $row['total'] - (int) $row['ai'] - (int) $row['search'], 'bots' => (int) $row['bots']], $rows);
    }

    /** @return list<string> distinct values of a column in the range, for filter dropdowns */
    public function values(string $kind, Filters $filters, string $column): array
    {
        global $wpdb;
        $column = in_array($column, ['source', 'campaign', 'content'], true) ? $column : 'source';
        return array_values(array_filter($wpdb->get_col($wpdb->prepare('SELECT DISTINCT ' . $column . ' FROM ' . Schema::traffic() . ' WHERE kind = %s AND day BETWEEN %s AND %s ORDER BY ' . $column, $kind, $filters->from, $filters->to)) ?: []));
    }

    public function prune(int $months): void
    {
        global $wpdb;
        $wpdb->query($wpdb->prepare('DELETE FROM ' . Schema::traffic() . ' WHERE day < %s', wp_date('Y-m-d', strtotime('-' . max(1, $months) . ' months'))));
    }
}
