<?php
/**
 * Restore the values recorded in an apply.php receipt.
 *
 * Usage: wp --skip-themes eval-file rollback.php <receipt.json>   (run by supplier.py on each environment)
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
    if (($entry['action'] ?? '') === 'update_addon') { // Restore the product's whole add-on list.
        $product = wc_get_product($entry['id']);
        if ($product) {
            $product->update_meta_data('_bk_addons', $entry['before_addons']);
            $product->save();
            $restored++;
        }
        continue;
    }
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
wp_cache_flush();
WP_CLI::success("Restored $restored, skipped $skipped (changed after apply).");
