<?php
declare(strict_types=1);
namespace BabyKangaroo\Modules\Homepage;

/** The same category tree drives navigation, tiles and catalog filtering. */
final class Navigation
{
    public function categories(array $products): array
    {
        $counts = []; $images = []; $modified = [];
        foreach ($products as $product) {
            foreach ($product['categoryIds'] as $id) {
                $counts[$id] = ($counts[$id] ?? 0) + 1;
                // ISO 8601 dates in one time zone compare as strings: the latest product change dates the category.
                if (($product['modified'] ?? '') > ($modified[$id] ?? '')) { $modified[$id] = $product['modified']; }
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
            $home = CategoryOptions::of($term->term_id);
            $result[] = [
                'id'=>$term->term_id, 'parent'=>$term->parent, 'name'=>$term->name, 'slug'=>$term->slug,
                // Category pages live on the storefront at /catalog/<slug> (the storefront builds the same URL).
                'url'=>'/catalog/' . rawurlencode($term->slug),
                'description'=>wp_strip_all_tags($term->description),
                'image'=>$image ?: ($images[$term->term_id] ?? ''), 'count'=>$counts[$term->term_id],
                'homeCard'=>$home['card'], 'homeStarred'=>$home['starred'], 'homeHidden'=>$home['hidden'],
                'modified'=>$modified[$term->term_id] ?? '',
            ];
        }
        return $result;
    }
}
