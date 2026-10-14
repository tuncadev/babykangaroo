<?php
/**
 * Read-only export of Viorina-sourced products and variations for plan.py.
 * Usage: wp --skip-themes eval-file export.php   (run by supplier.py on local and server)
 */
$items = [];
$ids = get_posts(['post_type' => ['product', 'product_variation'], 'post_status' => 'any',
    'numberposts' => -1, 'fields' => 'ids', 'meta_key' => '_bk_viorina_key', 'orderby' => 'ID', 'order' => 'ASC']);
foreach ($ids as $id) {
    $product = wc_get_product($id);
    if (! $product || $product->is_type('variable')) {
        continue; // Prices live on simple products and variations.
    }
    $parentId = $product->get_parent_id() ?: $id;
    $parent = $parentId === $id ? $product : wc_get_product($parentId);
    // Variation attributes as "Attribute name" => "value" (custom attributes keep their display names).
    $attributes = [];
    if ($product->is_type('variation') && $parent) {
        $names = [];
        foreach ($parent->get_attributes() as $slug => $attribute) {
            $names[$slug] = $attribute->get_name();
        }
        foreach ($product->get_attributes() as $slug => $value) {
            $attributes[$names[$slug] ?? $slug] = $value;
        }
    }
    $items[] = [
        'id' => $id,
        'parent_id' => $parentId,
        'parent_name' => $parent ? $parent->get_name() : '',
        'parent_status' => get_post_status($parentId),
        'source_id' => get_post_meta($parentId, '_bk_viorina_source_id', true),
        'key' => get_post_meta($id, '_bk_viorina_key', true),
        'parent_key' => get_post_meta($parentId, '_bk_viorina_key', true),
        'sku' => $product->get_sku(),
        'options' => $product->is_type('variation') ? wc_get_formatted_variation($product, true, false, false) : '',
        'attributes' => (object) $attributes,
        'regular_price' => $product->get_regular_price(),
        'cost' => $product->get_cogs_value(),
        'stock_status' => $product->get_stock_status(),
        'pricing' => get_post_meta($id, '_bk_viorina_pricing', true) ?: null,
    ];
}
// Product add-ons (babykangaroo-addons), by parent supplier key.
$addons = [];
foreach (get_posts(['post_type' => 'product', 'post_status' => 'any', 'numberposts' => -1, 'fields' => 'ids', 'meta_key' => '_bk_addons']) as $id) {
    $value = get_post_meta($id, '_bk_addons', true);
    if (is_array($value) && $value) {
        $addons[get_post_meta($id, '_bk_viorina_key', true)] = $value;
    }
}
echo wp_json_encode(['exported_at' => gmdate('c'), 'items' => $items, 'addons' => (object) $addons], JSON_UNESCAPED_UNICODE);
