<?php
declare(strict_types=1);
namespace BabyKangaroo\Insights;

defined('ABSPATH') || exit;

/**
 * «Зараз на сайті»: each open storefront tab sends a heartbeat with a random tab ID (sessionStorage, not a cookie)
 * and its current path. A tab counts as live for 90 seconds after its last heartbeat; older rows are deleted.
 */
final class LiveVisitors
{
    public const ACTIVE_SECONDS = 90;
    private const KEEP_SECONDS = 300;

    public function touch(string $tab, string $path): bool
    {
        global $wpdb;
        if (!preg_match('/^[a-z0-9]{12,24}$/', $tab)) {
            return false;
        }
        $path = '/' . ltrim(substr(sanitize_text_field(rawurldecode($path)), 0, 199), '/');
        $wpdb->query($wpdb->prepare(
            'INSERT INTO ' . Schema::live() . ' (tab, path, seen) VALUES (%s, %s, UTC_TIMESTAMP()) ON DUPLICATE KEY UPDATE path = VALUES(path), seen = VALUES(seen)',
            $tab, $path
        ));
        if (wp_rand(1, 20) === 1) {
            $wpdb->query($wpdb->prepare('DELETE FROM ' . Schema::live() . ' WHERE seen < UTC_TIMESTAMP() - INTERVAL %d SECOND', self::KEEP_SECONDS));
        }
        return true;
    }

    /** @return array{total: int, pages: list<array{path: string, label: string, url: string, count: int}>} */
    public function snapshot(): array
    {
        global $wpdb;
        $rows = $wpdb->get_results($wpdb->prepare(
            'SELECT path, COUNT(*) AS visitors FROM ' . Schema::live() . ' WHERE seen >= UTC_TIMESTAMP() - INTERVAL %d SECOND GROUP BY path ORDER BY visitors DESC',
            self::ACTIVE_SECONDS
        ), ARRAY_A) ?: [];
        $storefront = untrailingslashit((string) (get_option('babykangaroo_settings')['frontend_url'] ?? ''));
        $pages = array_map(fn (array $row): array => [
            'path' => (string) $row['path'],
            'label' => $this->label((string) $row['path']),
            'url' => $storefront ? $storefront . $row['path'] : '',
            'count' => (int) $row['visitors'],
        ], $rows);
        return ['total' => array_sum(array_column($pages, 'count')), 'pages' => array_slice($pages, 0, 12)];
    }

    private function label(string $path): string
    {
        if ($path === '/') {
            return 'Головна';
        }
        if (preg_match('#^/product/([^/?]+)#', $path, $match)) {
            $product = get_page_by_path(sanitize_title($match[1]), OBJECT, 'product');
            return $product ? get_the_title($product) : 'Товар';
        }
        if (str_starts_with($path, '/catalog')) {
            return 'Каталог';
        }
        return ['/cart' => 'Кошик', '/wishlist' => 'Обране', '/contacts' => 'Контакти', '/about' => 'Про нас'][$path] ?? $path;
    }
}
