<?php
declare(strict_types=1);
namespace BabyKangaroo\Modules\Homepage;

use BabyKangaroo\Classes\Contracts\ModuleInterface;

final class Module implements ModuleInterface
{
    public function register(): void
    {
        add_action('admin_menu', [$this, 'menu']);
        add_action('admin_init', [$this, 'settings']);
        add_action('admin_enqueue_scripts', [$this, 'assets']);
        add_action('admin_post_babykangaroo_preview', [new Preview(), 'open']);
        add_action('graphql_register_types', [$this, 'graphql']);
        (new CategoryOptions())->register();
    }

    public function menu(): void
    {
        add_theme_page('Головна BabyKangaroo', 'Головна сторінка', 'manage_options', 'babykangaroo-homepage', [$this, 'render']);
    }

    public function settings(): void
    {
        register_setting('babykangaroo_homepage', Content::OPTION, [
            'type' => 'array', 'sanitize_callback' => [new Content(), 'sanitize'], 'show_in_rest' => false,
        ]);
    }

    public function assets(string $hook): void
    {
        if ($hook === 'appearance_page_babykangaroo-homepage') { wp_enqueue_media(); }
    }

    public function render(): void
    {
        if (!current_user_can('manage_options')) { return; }
        $content = new Content();
        $copy = $content->copy();
        $fields = $content->fields();
        $selections = $content->selections();
        $products = function_exists('wc_get_products') ? wc_get_products(['status' => ['publish', 'draft'], 'limit' => -1, 'orderby' => 'title', 'order' => 'ASC']) : [];
        $previewUrl = wp_nonce_url(admin_url('admin-post.php?action=babykangaroo_preview'), 'babykangaroo_preview');
        require get_template_directory() . '/templates/admin/homepage.php';
    }

    public function graphql(): void
    {
        register_graphql_object_type('BabyKangarooCategory', ['fields' => [
            'id'=>['type'=>'Int'], 'parent'=>['type'=>'Int'], 'name'=>['type'=>'String'],
            'slug'=>['type'=>'String'], 'url'=>['type'=>'String'], 'description'=>['type'=>'String'],
            'image'=>['type'=>'String'], 'count'=>['type'=>'Int'],
            'homeCard'=>['type'=>'Int'], 'homeStarred'=>['type'=>'Boolean'], 'homeHidden'=>['type'=>'Boolean'],
            'modified'=>['type'=>'String'],
        ]]);
        register_graphql_object_type('BabyKangarooProductAttribute', ['fields' => [
            'name' => ['type' => 'String'], 'values' => ['type' => ['list_of' => 'String']],
        ]]);
        register_graphql_object_type('BabyKangarooHomeProduct', ['fields' => [
            'id' => ['type' => 'Int'], 'name' => ['type' => 'String'], 'slug' => ['type' => 'String'],
            'image' => ['type' => 'String'], 'imageAlt' => ['type' => 'String'], 'gallery' => ['type' => ['list_of' => 'String']],
            'price' => ['type' => 'Float'], 'priceMax' => ['type' => 'Float'],
            'sku' => ['type' => 'String'], 'stockStatus' => ['type' => 'String'], 'modified' => ['type' => 'String'],
            'variable' => ['type' => 'Boolean'], 'draft' => ['type' => 'Boolean'],
            'categoryIds' => ['type' => ['list_of' => 'Int']], 'categorySlugs' => ['type' => ['list_of' => 'String']],
            'category' => ['type' => 'String'], 'categoryLabel' => ['type' => 'String'], 'description' => ['type' => 'String'],
            'excerpt' => ['type' => 'String'], 'descriptionHtml' => ['type' => 'String'],
            'attributes' => ['type' => ['list_of' => 'BabyKangarooProductAttribute']],
        ]]);
        register_graphql_object_type('BabyKangarooHomepage', ['fields' => [
            'categories' => ['type' => ['list_of' => 'BabyKangarooCategory']],
            'copy' => ['type' => 'String'], 'selections' => ['type' => 'String'],
            'products' => ['type' => ['list_of' => 'BabyKangarooHomeProduct']],
        ]]);
        register_graphql_object_type('BabyKangarooVariantAttribute', ['fields' => [
            'name' => ['type' => 'String'], 'value' => ['type' => 'String'],
        ]]);
        register_graphql_object_type('BabyKangarooVariant', ['fields' => [
            'id' => ['type' => 'Int'], 'productId' => ['type' => 'Int'], 'sku' => ['type' => 'String'],
            'price' => ['type' => 'Float'], 'stockStatus' => ['type' => 'String'], 'image' => ['type' => 'String'],
            'gallery' => ['type' => ['list_of' => 'String']],
            'attributes' => ['type' => ['list_of' => 'BabyKangarooVariantAttribute']],
        ]]);
        // Variations stay out of the homepage query (it reaches the browser); structured data and feeds ask for them.
        register_graphql_field('RootQuery', 'babyKangarooVariants', [
            'type' => ['list_of' => 'BabyKangarooVariant'], 'args' => ['productId' => ['type' => 'Int']],
            'resolve' => static fn(mixed $root, array $args): array => (new Variants())->of(isset($args['productId']) ? (int) $args['productId'] : null),
        ]);
        register_graphql_field('RootQuery', 'babyKangarooHomepage', [
            'type' => 'BabyKangarooHomepage', 'args' => ['preview' => ['type' => 'Boolean']],
            'resolve' => [$this, 'resolve'],
        ]);
    }

    public function resolve(mixed $root, array $args): array
    {
        $preview = !empty($args['preview']);
        if ($preview) {
            $token = sanitize_text_field(wp_unslash($_SERVER['HTTP_X_BABYKANGAROO_PREVIEW'] ?? ''));
            if (!(new Preview())->valid($token)) {
                throw new \GraphQL\Error\UserError('Preview authorization required.');
            }
            nocache_headers();
        }
        $content = new Content();
        $products = (new Catalog())->products($preview);
        return ['copy' => wp_json_encode($content->copy()), 'selections' => wp_json_encode($content->selections()), 'products' => $products, 'categories' => (new Navigation())->categories($products)];
    }
}
