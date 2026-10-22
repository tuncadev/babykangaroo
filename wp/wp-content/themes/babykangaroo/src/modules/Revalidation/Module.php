<?php
declare(strict_types=1);
namespace BabyKangaroo\Modules\Revalidation;

use BabyKangaroo\Classes\Contracts\ModuleInterface;
use BabyKangaroo\Classes\Settings;
use BabyKangaroo\Modules\Homepage\Content;
use BabyKangaroo\Modules\Homepage\Preview;

/**
 * Tells the storefront to refresh its cached catalog (POST <storefront>/api/revalidate, next/app/api/revalidate)
 * when products, variations, prices, stock status, product categories, the homepage settings or «Дані магазину»
 * change. One call per request, sent at shutdown and signed with the shared preview secret like the account and
 * contact endpoints (HMAC-SHA256 of "<unix time>.<body>"). Failures are ignored: the storefront also refreshes on
 * its own every 10 minutes, so an older storefront without the route (404) or an unreachable one does no harm.
 */
final class Module implements ModuleInterface
{
    private const POST_TYPES = ['product', 'product_variation'];
    /** Meta written directly (not through WooCommerce CRUD) that the storefront shows. */
    private const META_KEYS = ['_price', '_regular_price', '_sale_price', '_stock_status', '_thumbnail_id', '_product_image_gallery'];
    private const OPTIONS = [Content::OPTION, 'bk_business_details'];

    private bool $pending = false;

    public function __construct(private readonly Settings $settings)
    {
    }

    public function register(): void
    {
        $queue = [$this, 'queue'];
        foreach ([
            'woocommerce_new_product', 'woocommerce_update_product', 'woocommerce_delete_product', 'woocommerce_trash_product',
            'woocommerce_new_product_variation', 'woocommerce_update_product_variation', 'woocommerce_delete_product_variation',
            'woocommerce_product_set_stock_status', 'woocommerce_variation_set_stock_status',
            'save_post_product', 'created_product_cat', 'edited_product_cat', 'delete_product_cat',
            // For tools that run without the theme hooks (wp --skip-themes): wp eval 'do_action("babykangaroo_catalog_changed");'
            'babykangaroo_catalog_changed',
        ] as $hook) {
            add_action($hook, $queue);
        }
        foreach (['trashed_post', 'untrashed_post', 'deleted_post'] as $hook) {
            add_action($hook, [$this, 'post']);
        }
        foreach (['added_post_meta', 'updated_post_meta', 'deleted_post_meta'] as $hook) {
            add_action($hook, [$this, 'meta'], 10, 3);
        }
        foreach (self::OPTIONS as $option) {
            add_action('add_option_' . $option, $queue);
            add_action('update_option_' . $option, $queue);
        }
        add_action('shutdown', [$this, 'send'], PHP_INT_MAX);
    }

    public function queue(): void
    {
        $this->pending = true;
    }

    public function post(mixed $postId): void
    {
        if (in_array(get_post_type((int) $postId), self::POST_TYPES, true)) {
            $this->pending = true;
        }
    }

    public function meta(mixed $metaId, mixed $postId, mixed $key): void
    {
        if (in_array($key, self::META_KEYS, true)) {
            $this->post($postId);
        }
    }

    public function send(): void
    {
        if (!$this->pending) {
            return;
        }
        $this->pending = false;
        $url = $this->settings->frontendUrl();
        $secret = (string) get_option(Preview::SECRET_OPTION, '');
        if ($url === '' || $secret === '') {
            return;
        }
        $body = '{}';
        $time = (string) time();
        // Non-blocking with a short timeout: the editor's save never waits on the storefront.
        wp_remote_post(rtrim($url, '/') . '/api/revalidate', [
            'blocking' => false, 'timeout' => 1, 'redirection' => 0, 'body' => $body,
            'headers' => [
                'Content-Type' => 'application/json',
                'X-BabyKangaroo-Time' => $time,
                'X-BabyKangaroo-Signature' => hash_hmac('sha256', $time . '.' . $body, $secret),
            ],
        ]);
    }
}
