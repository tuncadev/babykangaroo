<?php
/**
 * Move add-on variations into product add-ons on ONE environment (run by supplier.py).
 *
 * Usage: wp --skip-themes eval-file addons_migrate.php <addons-plan.json> <receipt.json> [dry-run]
 * Per product (found by supplier key): store `_bk_addons`, delete the listed add-on variations
 * (snapshot kept in the receipt), and drop the add-on attributes from the product and the remaining
 * variations. Refuses a product whose remaining variations would no longer be unique.
 */
[$planPath, $receiptPath] = [$args[0] ?? '', $args[1] ?? ''];
$dryRun = in_array('dry-run', $args, true);
if (! is_readable($planPath) || $receiptPath === '') {
    WP_CLI::error('Usage: addons_migrate.php <addons-plan.json> <receipt.json> [dry-run]');
}
require_once WPMU_PLUGIN_DIR . '/babykangaroo-addons/AddonRepository.php';
$repository = new \BabyKangaroo\Addons\AddonRepository();
$plan = json_decode(file_get_contents($planPath), true, 512, JSON_THROW_ON_ERROR);
$byKey = static function (string $key, string $type) {
    $ids = get_posts(['post_type' => $type, 'post_status' => 'any', 'fields' => 'ids', 'posts_per_page' => 2,
        'meta_key' => '_bk_viorina_key', 'meta_value' => $key]);
    return count($ids) === 1 ? (int) $ids[0] : 0;
};
$receipt = ['plan' => $plan['id'], 'dry_run' => $dryRun, 'products' => [], 'refused' => []];

foreach ($plan['products'] as $item) {
    $parent = ($id = $byKey($item['parent_key'], 'product')) ? wc_get_product($id) : null;
    if (! $parent || ! $parent->is_type('variable')) {
        $receipt['refused'][] = [$item['parent_key'], 'variable product not found'];
        continue;
    }
    $drop = [];
    foreach ($parent->get_attributes() as $slug => $attribute) {
        if (in_array($attribute->get_name(), $item['drop_attributes'], true)) {
            $drop[$slug] = $attribute->get_name();
        }
    }
    $remove = [];
    foreach ($item['remove_keys'] as $key) {
        $vid = $byKey($key, 'product_variation');
        if (! $vid || wp_get_post_parent_id($vid) !== $parent->get_id()) {
            $receipt['refused'][] = [$item['parent_key'], "variation $key not found"];
            continue 2;
        }
        $remove[] = $vid;
    }
    // Remaining variations must stay unique once the add-on attributes are gone.
    $remaining = array_diff($parent->get_children(), $remove);
    $combos = [];
    foreach ($remaining as $vid) {
        $values = array_diff_key(wc_get_product($vid)->get_attributes(), $drop);
        ksort($values);
        $combos[] = wp_json_encode($values);
    }
    if (count($combos) !== count(array_unique($combos))) {
        $receipt['refused'][] = [$item['parent_key'], 'remaining variations would not be unique'];
        continue;
    }
    $addons = array_map(static fn ($addon) => ['id' => $addon['id'], 'label' => $addon['label'],
        'prices' => array_map(static fn ($p) => array_intersect_key($p, array_flip(['when', 'price', 'cost', 'cells'])), $addon['prices'])], $item['addons']);
    $snapshot = [];
    foreach ($remove as $vid) {
        $v = wc_get_product($vid);
        $snapshot[] = ['id' => $vid, 'key' => get_post_meta($vid, '_bk_viorina_key', true), 'sku' => $v->get_sku(),
            'attributes' => $v->get_attributes(), 'regular_price' => $v->get_regular_price(), 'cost' => $v->get_cogs_value()];
    }
    if (! $dryRun) {
        foreach ($remove as $vid) {
            wc_get_product($vid)->delete(true);
        }
        foreach ($remaining as $vid) {
            $variation = wc_get_product($vid);
            $variation->set_attributes(array_diff_key($variation->get_attributes(), $drop));
            $variation->save();
        }
        $parent = wc_get_product($parent->get_id());
        $parent->set_attributes(array_diff_key($parent->get_attributes(), $drop));
        $repository->save($parent, $addons);
        WC_Product_Variable::sync($parent->get_id());
        wc_delete_product_transients($parent->get_id());
    }
    $receipt['products'][] = ['key' => $item['parent_key'], 'removed' => count($remove), 'remaining' => count($remaining),
        'dropped_attributes' => array_values($drop), 'addons' => $addons, 'removed_variations' => $snapshot];
}

if (! $dryRun) {
    wp_cache_flush();
    file_put_contents($receiptPath, wp_json_encode($receipt, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT));
}
echo wp_json_encode(['dry_run' => $dryRun, 'products' => count($receipt['products']),
    'removed' => array_sum(array_column($receipt['products'], 'removed')), 'refused' => $receipt['refused']], JSON_UNESCAPED_UNICODE), PHP_EOL;
