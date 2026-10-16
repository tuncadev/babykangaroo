<?php
declare(strict_types=1);
namespace BabyKangaroo\Insights;

defined('ABSPATH') || exit;

/** Visits of search engines, AI crawlers and link-preview fetchers, counted per day, bot and page. */
final class BotStats
{
    public const GROUPS = ['search' => 'Пошукові системи', 'ai-search' => 'AI-пошук і запити користувачів', 'ai-training' => 'AI-навчання', 'preview' => 'Попередній перегляд посилань', 'seo' => 'SEO-сервіси', 'other' => 'Інші'];
    private const MAX_VISITS = 20;

    /** @param list<mixed> $visits [{bot, group, path}] */
    public function record(array $visits): int
    {
        global $wpdb;
        $recorded = 0;
        foreach (array_slice($visits, 0, self::MAX_VISITS) as $visit) {
            if (!is_array($visit)) { continue; }
            $bot = substr(preg_replace('/[^A-Za-z0-9 ._-]/', '', (string) ($visit['bot'] ?? '')), 0, 40);
            $group = (string) ($visit['group'] ?? '');
            $path = '/' . ltrim(substr(sanitize_text_field(rawurldecode((string) ($visit['path'] ?? ''))), 0, 190), '/');
            if ($bot === '' || !isset(self::GROUPS[$group])) { continue; }
            $wpdb->query($wpdb->prepare(
                'INSERT INTO ' . Schema::bots() . ' (day, bot, bot_group, path, hits) VALUES (UTC_DATE(), %s, %s, %s, 1) ON DUPLICATE KEY UPDATE hits = hits + 1, bot_group = VALUES(bot_group)',
                $bot, $group, $path
            ));
            $recorded++;
        }
        return $recorded;
    }

    /** @return list<array{bot: string, bot_group: string, hits: int, pages: int, last_day: string}> */
    public function bots(int $days): array
    {
        global $wpdb;
        return array_map(static fn (array $row): array => ['bot' => (string) $row['bot'], 'bot_group' => (string) $row['bot_group'], 'hits' => (int) $row['hits'], 'pages' => (int) $row['pages'], 'last_day' => (string) $row['last_day']],
            $wpdb->get_results($wpdb->prepare(
                'SELECT bot, MAX(bot_group) AS bot_group, SUM(hits) AS hits, COUNT(DISTINCT path) AS pages, MAX(day) AS last_day FROM ' . Schema::bots() . ' WHERE day > UTC_DATE() - INTERVAL %d DAY GROUP BY bot ORDER BY hits DESC',
                $days
            ), ARRAY_A) ?: []);
    }

    /** @return list<array{path: string, hits: int, bots: int}> */
    public function pages(int $days, int $limit, string $group = ''): array
    {
        global $wpdb;
        $where = $group !== '' ? $wpdb->prepare(' AND bot_group = %s', $group) : '';
        return array_map(static fn (array $row): array => ['path' => (string) $row['path'], 'hits' => (int) $row['hits'], 'bots' => (int) $row['bots']],
            $wpdb->get_results($wpdb->prepare(
                'SELECT path, SUM(hits) AS hits, COUNT(DISTINCT bot) AS bots FROM ' . Schema::bots() . ' WHERE day > UTC_DATE() - INTERVAL %d DAY' . $where . ' GROUP BY path ORDER BY hits DESC LIMIT %d',
                $days, $limit
            ), ARRAY_A) ?: []);
    }
}
