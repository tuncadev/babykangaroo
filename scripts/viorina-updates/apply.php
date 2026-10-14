<?php
/**
 * Apply an owner-approved plan.json from plan.py.
 *
 * Usage: wp --path=wp --skip-themes eval-file scripts/viorina-updates/apply.php <plan.json> [use-suggested]
 * `use-suggested` also applies suggested selling prices where the supplier removed a retail cell.
 * Every change records its previous values in a receipt for rollback.php. Items changed since
 * planning are skipped, never overwritten.
 */
$planPath = realpath($args[0] ?? '');
if (! $planPath || ! is_readable($planPath)) {
    WP_CLI::error('Usage: apply.php <plan.json> [use-suggested]');
}
$useSuggested = in_array('use-suggested', $args, true);
$plan = json_decode(file_get_contents($planPath), true, 512, JSON_THROW_ON_ERROR);
$dir = dirname($planPath);
if (glob($dir . '/receipt-*.json')) {
    WP_CLI::error('This plan already has a receipt. Re-run plan.py for a fresh plan instead of applying twice.');
}

$money = static fn ($value): ?string => $value === null || $value === '' ? null : number_format((float) $value, 2, '.', '');
$receipt = ['plan' => $planPath, 'workbook_sha256' => $plan['workbook_sha256'], 'started_at' => gmdate('c'),
    'use_suggested' => $useSuggested, 'applied' => [], 'skipped' => []];

foreach ($plan['changes'] as $change) {
    $product = wc_get_product($change['id']);
    if (! $product) {
        $receipt['skipped'][] = [$change['id'], 'product no longer exists'];
        continue;
    }
    $before = ['regular_price' => $money($product->get_regular_price()), 'cost' => $money($product->get_cogs_value()),
        'stock_status' => $product->get_stock_status(), 'pricing' => get_post_meta($product->get_id(), '_bk_viorina_pricing', true),
        'minimum_retail' => get_post_meta($product->get_id(), '_bk_viorina_minimum_retail', true),
        'wholesale_cost' => get_post_meta($product->get_id(), '_bk_viorina_wholesale_cost', true),
        'discontinued' => get_post_meta($product->get_id(), '_bk_viorina_discontinued', true)];
    $planned = $change['current'];
    if ($before['regular_price'] !== $money($planned['regular_price']) || $before['cost'] !== $money($planned['cost'])
        || $before['stock_status'] !== $planned['stock_status']) {
        $receipt['skipped'][] = [$change['id'], 'changed since planning'];
        continue;
    }

    $pricing = is_array($before['pricing']) ? $before['pricing'] : [];
    if ($change['action'] === 'discontinue') {
        $product->set_stock_status('outofstock');
        $product->update_meta_data('_bk_viorina_discontinued', ['date' => gmdate('Y-m-d'),
            'workbook_sha256' => $plan['workbook_sha256'], 'evidence' => $change['evidence']]);
    } else {
        $new = $change['new'] ?? [];
        if ($useSuggested && empty($new['regular_price']) && ! empty($change['suggested_regular_price'])) {
            $new['regular_price'] = $change['suggested_regular_price'];
            $pricing['mode'] = 'suggested_scaled';
        }
        if (! $new) {
            continue; // Review-only item; nothing approved to write.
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
        $pricing['evidence_cells'] = $change['evidence'];
        $pricing['workbook_sha256'] = $plan['workbook_sha256'];
        $pricing['updated_at'] = gmdate('c');
        $pricing['review_notes'] = $change['notes'];
        $product->update_meta_data('_bk_viorina_pricing', $pricing);
    }
    $product->save();
    $receipt['applied'][] = ['id' => $change['id'], 'action' => $change['action'], 'before' => $before,
        'after' => ['regular_price' => $money($product->get_regular_price()), 'cost' => $money($product->get_cogs_value()),
            'stock_status' => $product->get_stock_status()]];
}

$receipt['finished_at'] = gmdate('c');
$receiptPath = $dir . '/receipt-' . gmdate('Ymd-His') . '.json';
file_put_contents($receiptPath, wp_json_encode($receipt, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT));

// The applied workbook becomes the baseline for the next comparison.
$statePath = dirname($dir) . '/state.json';
$state = is_readable($statePath) ? json_decode(file_get_contents($statePath), true) : [];
$state['previous_baseline'] = $plan['baseline'];
$state['baseline_workbook'] = $plan['workbook'];
$state['last_receipt'] = $receiptPath;
file_put_contents($statePath, wp_json_encode($state, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT));

WP_CLI::success(sprintf('Applied %d, skipped %d. Receipt: %s', count($receipt['applied']), count($receipt['skipped']), $receiptPath));
