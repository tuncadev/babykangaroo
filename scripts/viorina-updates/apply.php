<?php
/**
 * Apply an owner-confirmed supplier plan to ONE environment (run by supplier.py for server and local).
 *
 * Usage: wp --skip-themes eval-file apply.php <plan.json> <local|server> <receipt.json> [use-suggested] [dry-run]
 * dry-run performs every lookup and check but saves nothing and writes no receipt.
 * Items are found by supplier key (_bk_viorina_key). An item whose current values differ from
 * what the plan recorded for this environment is skipped, never overwritten.
 */
[$planPath, $env, $receiptPath] = [$args[0] ?? '', $args[1] ?? '', $args[2] ?? ''];
if (! is_readable($planPath) || ! in_array($env, ['local', 'server'], true) || $receiptPath === '') {
    WP_CLI::error('Usage: apply.php <plan.json> <local|server> <receipt.json> [use-suggested]');
}
if (! $dryRun && file_exists($receiptPath)) {
    WP_CLI::error("Receipt already exists for $env; this plan was applied. Create a fresh plan instead.");
}
$useSuggested = in_array('use-suggested', $args, true);
$dryRun = in_array('dry-run', $args, true);
$plan = json_decode(file_get_contents($planPath), true, 512, JSON_THROW_ON_ERROR);

$money = static fn ($value): ?string => $value === null || $value === '' ? null : number_format((float) $value, 2, '.', '');
$byKey = static function (string $key): int {
    $ids = get_posts(['post_type' => ['product', 'product_variation'], 'post_status' => 'any', 'fields' => 'ids',
        'posts_per_page' => 2, 'meta_key' => '_bk_viorina_key', 'meta_value' => $key]);
    return count($ids) === 1 ? (int) $ids[0] : 0;
};
$receipt = ['plan_id' => $plan['id'], 'environment' => $env, 'started_at' => gmdate('c'),
    'use_suggested' => $useSuggested, 'applied' => [], 'skipped' => []];

// Product add-on prices (babykangaroo-addons) live on the parent product's `_bk_addons`.
$applyAddon = static function (array $change) use ($env, $money, $dryRun, $useSuggested, $plan, &$receipt): void {
    $ids = get_posts(['post_type' => 'product', 'post_status' => 'any', 'fields' => 'ids', 'posts_per_page' => 2,
        'meta_key' => '_bk_viorina_key', 'meta_value' => $change['parent_key']]);
    $product = count($ids) === 1 ? wc_get_product($ids[0]) : null;
    $planned = $change['current'][$env] ?? null;
    $addons = $product ? $product->get_meta('_bk_addons') : null;
    if (! $product || ! $planned || ! is_array($addons)) {
        $receipt['skipped'][] = [$change['key'], 'add-on product not found'];
        return;
    }
    foreach ($addons as $a => $addon) {
        foreach ($addon['prices'] as $p => $entry) {
            if ($addon['id'] !== $change['addon']['id'] || ($entry['when'] ?? []) != $change['addon']['when']) {
                continue;
            }
            if ($money($entry['price'] ?? null) !== $money($planned['regular_price']) || $money($entry['cost'] ?? null) !== $money($planned['cost'])) {
                $receipt['skipped'][] = [$change['key'], 'changed since planning'];
                return;
            }
            $new = $change['new'] ?? [];
            if ($useSuggested && empty($new['regular_price']) && ! empty($change['suggested_regular_price'])) {
                $new['regular_price'] = $change['suggested_regular_price'];
            }
            $before = $addons;
            if (isset($new['regular_price'])) { $addons[$a]['prices'][$p]['price'] = $new['regular_price']; }
            if (isset($new['cost'])) { $addons[$a]['prices'][$p]['cost'] = $new['cost']; }
            $cells = [];
            foreach ($change['evidence'] ?? [] as $cell) {
                $cells[isset($cells['cost']) ? 'retail' : 'cost'] = $cell; // script cells are listed cost first, then retail
            }
            if ($cells) { $addons[$a]['prices'][$p]['cells'] = $cells + ($entry['cells'] ?? []); }
            if (! $dryRun) {
                (new \BabyKangaroo\Addons\AddonRepository())->save($product, $addons);
            }
            $receipt['applied'][] = ['id' => $product->get_id(), 'key' => $change['key'], 'action' => 'update_addon',
                'before_addons' => $before, 'after' => ['regular_price' => $new['regular_price'] ?? $entry['price'], 'cost' => $new['cost'] ?? ($entry['cost'] ?? null)]];
            return;
        }
    }
    $receipt['skipped'][] = [$change['key'], 'add-on price entry not found'];
};

foreach ($plan['changes'] as $change) {
    if ($change['action'] === 'update_addon') {
        $applyAddon($change);
        continue;
    }
    $key = $change['key'];
    $planned = $change['current'][$env] ?? null;
    $id = $byKey($key);
    $product = $id ? wc_get_product($id) : null;
    if (! $planned || ! $product) {
        $receipt['skipped'][] = [$key, $planned ? 'not found or not unique' : 'not present when planned'];
        continue;
    }
    $before = ['regular_price' => $money($product->get_regular_price()), 'cost' => $money($product->get_cogs_value()),
        'stock_status' => $product->get_stock_status(), 'pricing' => get_post_meta($id, '_bk_viorina_pricing', true),
        'minimum_retail' => get_post_meta($id, '_bk_viorina_minimum_retail', true),
        'wholesale_cost' => get_post_meta($id, '_bk_viorina_wholesale_cost', true),
        'discontinued' => get_post_meta($id, '_bk_viorina_discontinued', true)];
    if ($before['regular_price'] !== $money($planned['regular_price']) || $before['cost'] !== $money($planned['cost'])
        || $before['stock_status'] !== $planned['stock_status']) {
        $receipt['skipped'][] = [$key, 'changed since planning'];
        continue;
    }

    $pricing = is_array($before['pricing']) ? $before['pricing'] : [];
    if ($change['action'] === 'discontinue') {
        $product->set_stock_status('outofstock');
        $product->update_meta_data('_bk_viorina_discontinued', ['date' => gmdate('Y-m-d'), 'plan' => $plan['id'],
            'source' => $plan['source'], 'evidence' => $change['evidence'] ?? []]);
    } else {
        $new = $change['new'] ?? [];
        if ($useSuggested && empty($new['regular_price']) && ! empty($change['suggested_regular_price'])) {
            $new['regular_price'] = $change['suggested_regular_price'];
            $pricing['mode'] = 'suggested_scaled';
        }
        if (! $new) {
            continue; // Needs a decision; nothing confirmed to write.
        }
        if (isset($new['regular_price'])) {
            $product->set_regular_price($new['regular_price']);
            $product->update_meta_data('_bk_viorina_minimum_retail', $new['regular_price']);
            $pricing['regular_price'] = $new['regular_price'];
        }
        if (isset($new['cost'])) {
            $product->set_cogs_value((float) $new['cost']);
            $product->update_meta_data('_bk_viorina_wholesale_cost', $new['cost']);
            $pricing['cost'] = $new['cost'];
        }
        if (! empty($change['evidence'])) {
            $pricing['evidence_cells'] = $change['evidence'];
        }
        $pricing['source'] = $plan['source'];
        $pricing['updated_at'] = gmdate('c');
        $pricing['review_notes'] = $change['notes'] ?? [];
        $product->update_meta_data('_bk_viorina_pricing', $pricing);
    }
    if ($dryRun) {
        $receipt['applied'][] = ['key' => $key, 'action' => $change['action']];
        continue;
    }
    $product->save();
    $receipt['applied'][] = ['id' => $id, 'key' => $key, 'action' => $change['action'], 'before' => $before,
        'after' => ['regular_price' => $money($product->get_regular_price()), 'cost' => $money($product->get_cogs_value()),
            'stock_status' => $product->get_stock_status()]];
}

if (! $dryRun) {
    wp_cache_flush();
    $receipt['finished_at'] = gmdate('c');
    file_put_contents($receiptPath, wp_json_encode($receipt, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT));
}
echo wp_json_encode(['environment' => $env, 'dry_run' => $dryRun, 'applied' => count($receipt['applied']),
    'skipped' => count($receipt['skipped']), 'skipped_items' => array_slice($receipt['skipped'], 0, 20)], JSON_UNESCAPED_UNICODE), PHP_EOL;
