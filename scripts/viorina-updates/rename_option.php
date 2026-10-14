<?php
/**
 * Rename one attribute value of a variable product on ONE environment (run by supplier.py).
 *
 * Usage: wp --skip-themes eval-file rename_option.php <parent-key> <attribute name> <old value> <new value> <receipt.json> [dry-run]
 * Updates the parent's custom attribute options and every variation using the old value.
 * Product is found by supplier key; nothing else (prices, stock, keys) changes.
 */
[$key, $name, $old, $new, $receiptPath] = array_pad(array_slice($args, 0, 5), 5, '');
$dryRun = in_array('dry-run', $args, true);
if ($key === '' || $name === '' || $old === '' || $new === '' || $receiptPath === '') {
    WP_CLI::error('Usage: rename_option.php <parent-key> <attribute> <old> <new> <receipt.json> [dry-run]');
}
$ids = get_posts(['post_type' => 'product', 'post_status' => 'any', 'fields' => 'ids', 'posts_per_page' => 2,
    'meta_key' => '_bk_viorina_key', 'meta_value' => $key]);
$parent = count($ids) === 1 ? wc_get_product($ids[0]) : null;
if (! $parent || ! $parent->is_type('variable')) {
    WP_CLI::error("$key: variable product not found or not unique.");
}

$attributes = $parent->get_attributes();
$slug = null;
foreach ($attributes as $attributeSlug => $attribute) {
    if (! $attribute->is_taxonomy() && $attribute->get_name() === $name) {
        $slug = $attributeSlug;
    }
}
if ($slug === null || ! in_array($old, $attributes[$slug]->get_options(), true)) {
    WP_CLI::error("$key: attribute \"$name\" with value \"$old\" not found.");
}
if (in_array($new, $attributes[$slug]->get_options(), true)) {
    WP_CLI::error("$key: \"$new\" already exists; renaming would merge two options.");
}

$changed = [];
foreach ($parent->get_children() as $childId) {
    $variation = wc_get_product($childId);
    $values = $variation->get_attributes();
    if (($values[$slug] ?? null) === $old) {
        $changed[] = $childId;
        if (! $dryRun) {
            $values[$slug] = $new;
            $variation->set_attributes($values);
            $variation->save();
        }
    }
}
if (! $dryRun) {
    $options = array_map(static fn ($value) => $value === $old ? $new : $value, $attributes[$slug]->get_options());
    $attributes[$slug]->set_options($options);
    $parent->set_attributes($attributes);
    $parent->save();
    WC_Product_Variable::sync($parent->get_id());
    wc_delete_product_transients($parent->get_id());
    file_put_contents($receiptPath, wp_json_encode(['key' => $key, 'attribute' => $name, 'old' => $old, 'new' => $new,
        'parent_id' => $parent->get_id(), 'variation_ids' => $changed, 'at' => gmdate('c')], JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT));
}
echo wp_json_encode(['key' => $key, 'dry_run' => $dryRun, 'variations' => count($changed)], JSON_UNESCAPED_UNICODE), PHP_EOL;
