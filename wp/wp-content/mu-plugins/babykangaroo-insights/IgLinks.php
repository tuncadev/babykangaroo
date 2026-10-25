<?php
declare(strict_types=1);
namespace BabyKangaroo\Insights;

defined('ABSPATH') || exit;

/**
 * Tiles of the storefront's Instagram link page /ig (owner request 2026-10-25): the profile's bio links there, and
 * each tile opens a shop page tagged with utm_content, so organic posts are counted per post in «Пости й оголошення».
 * Option `bk_ig_links`; public `GET babykangaroo/v1/ig-links` (only what the page shows).
 */
final class IgLinks
{
    private const OPTION = 'bk_ig_links';
    public const MAX = 60;

    public function register(): void
    {
        add_action('rest_api_init', function (): void {
            register_rest_route('babykangaroo/v1', '/ig-links', ['methods' => 'GET', 'permission_callback' => '__return_true', 'callback' => fn () => rest_ensure_response(['links' => $this->all()])]);
        });
    }

    /** @return list<array{title: string, path: string, content: string, image: string}> */
    public function all(): array
    {
        $stored = get_option(self::OPTION, []);
        return array_values(array_filter(array_map([$this, 'clean'], is_array($stored) ? $stored : [])));
    }

    /** @param list<array<string, mixed>> $rows */
    public function save(array $rows): void
    {
        update_option(self::OPTION, array_slice(array_values(array_filter(array_map([$this, 'clean'], $rows))), 0, self::MAX), false);
        do_action('babykangaroo_catalog_changed');  // the storefront re-reads /ig with the catalog
    }

    /** @return array{title: string, path: string, content: string, image: string}|null */
    private function clean(mixed $row): ?array
    {
        if (!is_array($row)) { return null; }
        $title = mb_substr(sanitize_text_field((string) ($row['title'] ?? '')), 0, 80);
        $path = trim((string) ($row['path'] ?? ''));
        if (preg_match('#^https?://[^/]+(/.*)?$#i', $path, $match)) { $path = $match[1] ?? '/'; }
        $path = Sources::path(strtok($path, '?#') ?: '/');
        $content = Sources::slug($row['content'] ?? '', 60);
        $image = esc_url_raw(trim((string) ($row['image'] ?? '')), ['https']);
        return $title !== '' && $content !== '' ? ['title' => $title, 'path' => $path, 'content' => $content, 'image' => $image] : null;
    }
}
