<?php
declare(strict_types=1);
namespace BabyKangaroo\Modules\Homepage;

/** Published variations with public data only (retail price, SKU, stock, image, attribute values) for structured data and feeds. */
final class Variants
{
    public function of(?int $productId): array
    {
        if (!function_exists('wc_get_products')) {
            return [];
        }
        $parents = $productId
            ? array_filter([wc_get_product($productId)])
            : wc_get_products(['status' => ['publish'], 'type' => 'variable', 'limit' => -1]);
        $result = [];
        foreach ($parents as $parent) {
            if (!$parent->is_type('variable') || $parent->get_status() !== 'publish' || $parent->get_catalog_visibility() === 'hidden') {
                continue;
            }
            $children = array_filter(array_map('wc_get_product', $parent->get_children()));
            $media = VariantMedia::forProducts($children);
            foreach ($children as $variation) {
                if (!$variation || $variation->get_status() !== 'publish' || !is_numeric($variation->get_price())) {
                    continue;
                }
                $images = $media[$variation->get_id()] ?? ['image' => '', 'gallery' => []];
                $result[] = [
                    'id' => $variation->get_id(), 'productId' => $parent->get_id(), 'sku' => $variation->get_sku(),
                    'price' => (float) $variation->get_price(), 'stockStatus' => $variation->get_stock_status(),
                    'image' => $images['image'], 'gallery' => $images['gallery'],
                    'attributes' => $this->attributes($variation),
                ];
            }
        }
        return $result;
    }

    private function attributes(\WC_Product_Variation $variation): array
    {
        $rows = [];
        foreach ($variation->get_variation_attributes(false) as $taxonomy => $value) {
            if ($value === '') { continue; }
            $term = taxonomy_exists($taxonomy) ? get_term_by('slug', $value, $taxonomy) : false;
            $rows[] = ['name' => wc_attribute_label($taxonomy, $variation), 'value' => $term ? $term->name : $value];
        }
        return $rows;
    }
}
