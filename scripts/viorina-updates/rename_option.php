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
$storedAttributes = get_post_meta($parent->get_id(), '_product_attributes', true);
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
if (!is_array($storedAttributes) || !isset($storedAttributes[$slug]) || !empty($storedAttributes[$slug]['is_taxonomy'])) {
    WP_CLI::error("$key: stored custom attribute key not found; refusing to regenerate keys.");
}

$changed = [];
$beforeVariations = [];
foreach ($parent->get_children() as $childId) {
    $value = get_post_meta($childId, 'attribute_' . $slug, true);
    if ($value === $old) {
        $changed[] = $childId;
        $beforeVariations[$childId] = $value;
    }
}
if (! $dryRun) {
    // Save the full before-state before any write so even a partial apply can be recovered.
    $receipt = ['key' => $key, 'attribute' => $name, 'old' => $old, 'new' => $new,
        'parent_id' => $parent->get_id(), 'variation_ids' => $changed, 'attribute_key' => $slug,
        'before_parent_attributes' => $storedAttributes, 'before_variations' => $beforeVariations,
        'status' => 'started', 'at' => gmdate('c')];
    if (file_put_contents($receiptPath, wp_json_encode($receipt, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT)) === false) {
        WP_CLI::error('Cannot write the recovery receipt; nothing changed.');
    }
    $options = array_map(static fn ($value) => $value === $old ? $new : $value, $attributes[$slug]->get_options());
    $afterAttributes = $storedAttributes;
    $afterAttributes[$slug]['value'] = wc_implode_text_attributes($options);
    // Intentionally preserve the stored keys. CRUD set_attributes() re-slugs the display name with today's
    // transliteration rules; sync() can then discard the parent's attributes because its children use old keys.
    foreach ($changed as $childId) {
        if (!update_post_meta($childId, 'attribute_' . $slug, wp_slash($new), $old)) {
            WP_CLI::error("$key: variation $childId changed during apply; inspect the recovery receipt.");
        }
        clean_post_cache($childId);
    }
    if (!update_post_meta($parent->get_id(), '_product_attributes', wp_slash($afterAttributes), $storedAttributes)) {
        WP_CLI::error("$key: parent changed during apply; inspect the recovery receipt.");
    }
    wc_delete_product_transients($parent->get_id());
    clean_post_cache($parent->get_id());
    if (get_post_meta($parent->get_id(), '_product_attributes', true) !== $afterAttributes) {
        WP_CLI::error("$key: parent read-back differs; inspect the recovery receipt.");
    }
    foreach ($changed as $childId) {
        if (get_post_meta($childId, 'attribute_' . $slug, true) !== $new) {
            WP_CLI::error("$key: variation read-back differs; inspect the recovery receipt.");
        }
    }
    $receipt['status'] = 'applied_and_read_back';
    file_put_contents($receiptPath, wp_json_encode($receipt, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT));
}
echo wp_json_encode(['key' => $key, 'dry_run' => $dryRun, 'variations' => count($changed)], JSON_UNESCAPED_UNICODE), PHP_EOL;
