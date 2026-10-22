<?php
declare(strict_types=1);
namespace BabyKangaroo\Import;

final class MediaImporter
{
    private array $ids = [];
    private array $failures = [];
    private array $created = [];

    public function __construct(private readonly array $media)
    {
        require_once ABSPATH . 'wp-admin/includes/file.php';
        require_once ABSPATH . 'wp-admin/includes/media.php';
        require_once ABSPATH . 'wp-admin/includes/image.php';
    }

    public function attach(string $url, int $parent, string $label): int
    {
        $item = $this->media[$url] ?? null;
        if (!$item || $item['status'] !== 'ready') {
            $this->failures[$url] = $item['error'] ?? 'Source image unavailable';
            return 0;
        }
        $hash = $item['sha256'];
        if (isset($this->ids[$hash])) {
            return $this->ids[$hash];
        }
        $existing = get_posts(['post_type' => 'attachment', 'post_status' => 'inherit', 'fields' => 'ids',
            'posts_per_page' => 1, 'meta_key' => '_bk_viorina_image_hash', 'meta_value' => $hash]);
        if ($existing) {
            return $this->ids[$hash] = (int) $existing[0];
        }
        $extension = $item['extension'] ?? 'webp';
        $temporary = wp_tempnam('viorina.' . $extension);
        if (!$temporary || !copy($item['path'], $temporary)) {
            $this->failures[$url] = 'Could not stage image for WordPress';
            return 0;
        }
        $file = ['name' => 'viorina-' . substr($hash, 0, 24) . '.' . $extension, 'tmp_name' => $temporary];
        $id = media_handle_sideload($file, $parent, $label);
        if (is_wp_error($id)) {
            @unlink($temporary);
            $this->failures[$url] = $id->get_error_message();
            return 0;
        }
        update_post_meta($id, '_bk_viorina_image_hash', $hash);
        update_post_meta($id, '_bk_viorina_source_url', esc_url_raw($url));
        // Shared source images can belong to multiple variants: do not invent color-specific alt text.
        // The product name is the alt; an image reused by another product keeps the first product's name.
        update_post_meta($id, '_wp_attachment_image_alt', sanitize_text_field($label));
        $this->created[] = (int) $id;
        return $this->ids[$hash] = (int) $id;
    }

    public function attachAll(array $urls, int $parent, string $label, string $kind): array
    {
        $ids = [];
        foreach ($urls as $url) {
            if (($this->media[$url]['kind'] ?? 'image') !== $kind) {
                continue;
            }
            $id = $this->attach($url, $parent, $label);
            if ($id) {
                $ids[] = $id;
            }
        }
        return array_values(array_unique($ids));
    }

    public function report(): array
    {
        return ['created_attachment_ids' => $this->created, 'image_failures' => $this->failures];
    }
}
