<?php
declare(strict_types=1);
namespace BabyKangaroo\Modules\Homepage;

/** The same category tree drives navigation, tiles and catalog filtering. */
final class Navigation
{
    public function categories(array $products): array
    {
        $counts = []; $images = [];
        foreach ($products as $product) {
            foreach ($product['categoryIds'] as $id) {
                $counts[$id] = ($counts[$id] ?? 0) + 1;
                if (!isset($images[$id]) && $product['image']) { $images[$id] = $product['image']; }
            }
        }
        $terms = get_terms(['taxonomy'=>'product_cat', 'hide_empty'=>false, 'orderby'=>'menu_order', 'order'=>'ASC']);
        if (is_wp_error($terms)) { return []; }
        $result = [];
        foreach ($terms as $term) {
            if (empty($counts[$term->term_id])) { continue; }
            $thumbnail = (int)get_term_meta($term->term_id, 'thumbnail_id', true);
            $image = $thumbnail ? wp_get_attachment_image_url($thumbnail, 'large') : false;
            $result[] = [
                'id'=>$term->term_id, 'parent'=>$term->parent, 'name'=>$term->name, 'slug'=>$term->slug,
                // The homepage currently hosts catalog browsing; no nonexistent product-category routes.
                'url'=>'/?category=' . rawurlencode($term->slug) . '#collection',
                'description'=>wp_strip_all_tags($term->description),
                'image'=>$image ?: ($images[$term->term_id] ?? ''), 'count'=>$counts[$term->term_id],
            ];
        }
        return $result;
    }
}
