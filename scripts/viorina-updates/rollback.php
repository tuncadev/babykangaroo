<?php
/**
 * Restore the values recorded in an apply.php receipt.
 *
 * Usage: wp --path=wp --skip-themes eval-file scripts/viorina-updates/rollback.php <receipt.json>
 * Items edited after the apply are skipped so later manual changes are not lost.
 */
$receiptPath = realpath($args[0] ?? '');
if (! $receiptPath || ! is_readable($receiptPath)) {
    WP_CLI::error('Usage: rollback.php <receipt.json>');
}
$receipt = json_decode(file_get_contents($receiptPath), true, 512, JSON_THROW_ON_ERROR);
if (! empty($receipt['rolled_back_at'])) {
    WP_CLI::error('This receipt was already rolled back.');
}
$money = static fn ($value): ?string => $value === null || $value === '' ? null : number_format((float) $value, 2, '.', '');
$restored = $skipped = 0;
$restoreMeta = static function (WC_Product $product, string $key, $value): void {
    $value === '' || $value === null ? $product->delete_meta_data($key) : $product->update_meta_data($key, $value);
};

foreach ($receipt['applied'] as $entry) {
    $product = wc_get_product($entry['id']);
    $after = $entry['after'];
    if (! $product || $money($product->get_regular_price()) !== $after['regular_price']
        || $money($product->get_cogs_value()) !== $after['cost'] || $product->get_stock_status() !== $after['stock_status']) {
        $skipped++;
        continue;
    }
    $before = $entry['before'];
    $product->set_regular_price($before['regular_price'] ?? '');
    $product->set_cogs_value($before['cost'] === null ? null : (float) $before['cost']);
    $product->set_stock_status($before['stock_status']);
    $restoreMeta($product, '_bk_viorina_pricing', $before['pricing']);
    $restoreMeta($product, '_bk_viorina_minimum_retail', $before['minimum_retail']);
    $restoreMeta($product, '_bk_viorina_wholesale_cost', $before['wholesale_cost']);
    $restoreMeta($product, '_bk_viorina_discontinued', $before['discontinued']);
    $product->save();
    $restored++;
}

$receipt['rolled_back_at'] = gmdate('c');
file_put_contents($receiptPath, wp_json_encode($receipt, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT));
$statePath = dirname(dirname($receiptPath)) . '/state.json';
if (is_readable($statePath)) {
    $state = json_decode(file_get_contents($statePath), true);
    if (($state['last_receipt'] ?? '') === $receiptPath) {
        $state['baseline_workbook'] = $state['previous_baseline'] ?? null;
        unset($state['last_receipt']);
        file_put_contents($statePath, wp_json_encode(array_filter($state), JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT));
    }
}
WP_CLI::success("Restored $restored, skipped $skipped (changed after apply).");
