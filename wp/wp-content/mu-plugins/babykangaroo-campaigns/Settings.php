<?php
declare(strict_types=1);
namespace BabyKangaroo\Campaigns;
defined('ABSPATH') || exit;

final class Settings
{
    public const OPTION = 'bk_campaigns';
    public const TEXT = ['heroEyebrow','heroTitle','heroAccent','heroLead','roomTitle','roomAccent','roomLead'];
    public const PRODUCTS = ['featuredSlug','roomWhiteSlug','roomOakSlug'];

    public function register(): void
    {
        add_action('rest_api_init', function (): void {
            register_rest_route('babykangaroo/v1', '/campaigns', [
                'methods' => 'GET', 'permission_callback' => '__return_true',
                'callback' => fn (): \WP_REST_Response => rest_ensure_response($this->get()),
            ]);
        });
        add_action('admin_init', function (): void {
            register_setting('bk_campaigns', self::OPTION, ['type'=>'array', 'sanitize_callback'=>[$this,'sanitize'], 'show_in_rest'=>false]);
        });
        add_filter('option_page_capability_bk_campaigns', static fn (): string => 'manage_woocommerce');
        foreach (['add_option_' . self::OPTION, 'update_option_' . self::OPTION] as $hook) {
            add_action($hook, static function (): void { do_action('babykangaroo_catalog_changed'); });
        }
    }

    public function defaults(): array
    {
        return json_decode((string) file_get_contents(__DIR__ . '/defaults.json'), true, 512, JSON_THROW_ON_ERROR);
    }

    public function get(): array
    {
        $defaults = $this->defaults();
        $saved = get_option(self::OPTION, []);
        if (!is_array($saved)) { return $defaults; }
        $result = array_replace($defaults, array_intersect_key($saved, array_flip([...self::TEXT, ...self::PRODUCTS])));
        foreach ($defaults['families'] as $key => $family) {
            $result['families'][$key] = array_replace($family, is_array($saved['families'][$key] ?? null) ? $saved['families'][$key] : []);
        }
        return $result;
    }

    public function sanitize(mixed $input): array
    {
        $input = is_array($input) ? $input : [];
        $result = $this->defaults();
        foreach (self::TEXT as $key) { $result[$key] = sanitize_textarea_field($input[$key] ?? $result[$key]); }
        foreach (self::PRODUCTS as $key) { $result[$key] = $this->productSlug($input[$key] ?? $result[$key]); }
        foreach ($result['families'] as $key => $family) {
            $row = is_array($input['families'][$key] ?? null) ? $input['families'][$key] : [];
            foreach (['label','title','accent','intro','note'] as $field) {
                $result['families'][$key][$field] = sanitize_textarea_field($row[$field] ?? $family[$field]);
            }
            $result['families'][$key]['imageSlug'] = $this->productSlug($row['imageSlug'] ?? $family['imageSlug']);
            if ($key !== 'all') {
                $terms = is_array($row['terms'] ?? null) ? $row['terms'] : [];
                $result['families'][$key]['terms'] = array_values(array_filter(array_unique(array_map('sanitize_title', $terms)), static fn (string $slug): bool => (bool) term_exists($slug, 'product_cat')));
            }
        }
        return $result;
    }

    private function productSlug(mixed $value): string
    {
        $slug = sanitize_title((string) $value);
        if ($slug === '') { return ''; }
        $post = get_page_by_path($slug, OBJECT, 'product');
        return $post && $post->post_status === 'publish' ? $slug : '';
    }
}
