<?php
declare(strict_types=1);
namespace BabyKangaroo\Modules\Homepage;

final class Catalog
{
    /** Placeholder the Viorina import wrote on every attachment; treated as missing so data stays untouched. */
    private const IMPORT_ALT = 'Зображення товару Viorina Deko';

    public function products(bool $preview): array
    {
        if (!function_exists('wc_get_products')) {
            return [];
        }
        $products = wc_get_products([
            'status' => $preview ? ['publish', 'draft'] : ['publish'],
            'limit' => -1, 'orderby' => 'title', 'order' => 'ASC',
        ]);
        $result = [];
        foreach ($products as $product) {
            if (!$preview && $product->get_catalog_visibility() === 'hidden') {
                continue;
            }
            $prices = $product->is_type('variable')
                ? array_values($product->get_variation_prices()['price']) : [$product->get_price()];
            $prices = array_values(array_filter($prices, static fn($value): bool => $value !== '' && is_numeric($value)));
            $categories = wp_get_post_terms($product->get_id(), 'product_cat');
            $categoryIds = []; $categorySlugs = []; $label = ''; $group = '';
            if (!is_wp_error($categories)) {
                foreach ($categories as $term) {
                    $ids = array_merge([$term->term_id], get_ancestors($term->term_id, 'product_cat', 'taxonomy'));
                    foreach ($ids as $id) {
                        $ancestor = get_term($id, 'product_cat');
                        if (!$ancestor || is_wp_error($ancestor)) { continue; }
                        $categoryIds[] = (int)$id; $categorySlugs[] = $ancestor->slug;
                        if (!$ancestor->parent) { $group = $ancestor->slug; }
                    }
                    $label = implode(' · ', array_reverse(array_map(static fn($id) => get_term($id, 'product_cat')->name, $ids)));
                }
            }
            $name = $product->get_name();
            $images = array_filter(array_merge([$product->get_image_id()], $product->get_gallery_image_ids()));
            $image = wp_get_attachment_image_url($product->get_image_id(), 'large') ?: '';
            $result[] = [
                'id' => $product->get_id(), 'name' => $name, 'slug' => $product->get_slug(),
                'image' => $image, 'imageAlt' => self::alt((int) $product->get_image_id(), $name),
                'gallery' => array_values(array_filter(array_map(static fn($id) => wp_get_attachment_image_url($id, 'large'), array_slice($images, 0, 8)))),
                'price' => $prices ? (float) min($prices) : null,
                'priceMax' => $prices ? (float) max($prices) : null,
                // Search engines and feeds: SKU, stock (out of stock only for discontinued products) and last change.
                'sku' => $product->get_sku(), 'stockStatus' => $product->get_stock_status(),
                'modified' => $product->get_date_modified()?->date('c') ?? '',
                'variable' => $product->is_type('variable'), 'draft' => $product->get_status() === 'draft',
                'category' => $group, 'categoryLabel' => $label,
                'categoryIds' => array_values(array_unique($categoryIds)), 'categorySlugs' => array_values(array_unique($categorySlugs)),
                'description' => html_entity_decode(wp_strip_all_tags($product->get_short_description() ?: $product->get_description()), ENT_QUOTES, 'UTF-8'),
                'descriptionHtml' => wp_kses_post($product->get_description()),
                'excerpt' => html_entity_decode(wp_strip_all_tags($product->get_short_description()), ENT_QUOTES, 'UTF-8'),
                // Deliberate allowlist: no purchase costs, source records, or private meta.
                'attributes' => $this->attributes($product),
            ];
        }
        return $result;
    }

    /** Stored alt unless empty or the import placeholder; otherwise the product name. */
    private static function alt(int $imageId, string $name): string
    {
        $alt = $imageId ? trim((string) get_post_meta($imageId, '_wp_attachment_image_alt', true)) : '';
        if ($alt !== '' && $alt !== self::IMPORT_ALT) {
            return $alt;
        }
        return $name;
    }

    private function attributes(\WC_Product $product): array
    {
        $rows = [];
        foreach ($product->get_attributes() as $attribute) {
            if (!$attribute->get_visible()) { continue; }
            $values = $attribute->is_taxonomy()
                ? wc_get_product_terms($product->get_id(), $attribute->get_name(), ['fields' => 'names'])
                : $attribute->get_options();
            $rows[] = ['name' => wc_attribute_label($attribute->get_name()), 'values' => array_values($values)];
        }
        return $rows;
    }

}
