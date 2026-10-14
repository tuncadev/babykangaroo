<?php
/**
 * New supplier products on ONE environment (run by supplier.py for local and server).
 *
 *   wp --skip-themes eval-file products.php create  <bundle-dir> <receipt.json>
 *   wp --skip-themes eval-file products.php publish <keys.json>  <receipt.json>
 *
 * create: the bundle holds spec.json (products in the viorina-import plan format) and
 * media/ (optimized images named <sha256>.<ext>). The original CatalogImporter builds drafts,
 * so local and server receive identical products, variations, keys, prices and images
 * (images deduplicated by content hash). Existing published products are never changed.
 * publish: publishes the listed parent product keys, only when every variation has a price.
 */
[$command, $input, $receiptPath] = [$args[0] ?? '', $args[1] ?? '', $args[2] ?? ''];
if (! in_array($command, ['create', 'publish'], true) || $input === '' || $receiptPath === '') {
    WP_CLI::error('Usage: products.php create <bundle-dir> <receipt.json> | publish <keys.json> <receipt.json>');
}
if (! class_exists('WC_Product')) {
    WP_CLI::error('WooCommerce must be active.');
}

if ($command === 'create') {
    $spec = json_decode(file_get_contents(rtrim($input, '/') . '/spec.json'), true, 512, JSON_THROW_ON_ERROR);
    $media = [];
    foreach ($spec['images'] as $name => $image) {
        $path = rtrim($input, '/') . '/media/' . $image['file'];
        if (! is_readable($path) || hash_file('sha256', $path) !== $image['sha256']) {
            WP_CLI::error("Image $name is missing or does not match its checksum.");
        }
        $media[$name] = ['path' => $path, 'sha256' => $image['sha256'], 'kind' => $image['kind'] ?? 'image',
            'extension' => pathinfo($image['file'], PATHINFO_EXTENSION), 'status' => 'ready'];
    }
    require_once __DIR__ . '/MediaImporter.php';
    require_once __DIR__ . '/CatalogImporter.php';
    $plan = ['products' => $spec['products'], 'source_sha256' => $spec['id']];
    $importer = new \BabyKangaroo\Import\CatalogImporter($plan, new \BabyKangaroo\Import\MediaImporter($media), $receiptPath);
    $importer->run(); // Writes the receipt; errors stop with a non-zero exit.
    return;
}

$keys = json_decode(file_get_contents($input), true, 512, JSON_THROW_ON_ERROR);
$receipt = ['published' => [], 'refused' => [], 'at' => gmdate('c')];
foreach ($keys as $key) {
    $ids = get_posts(['post_type' => 'product', 'post_status' => 'any', 'fields' => 'ids', 'posts_per_page' => 2,
        'meta_key' => '_bk_viorina_key', 'meta_value' => $key]);
    $product = count($ids) === 1 ? wc_get_product($ids[0]) : null;
    if (! $product) {
        $receipt['refused'][] = [$key, 'not found or not unique'];
        continue;
    }
    $children = $product->is_type('variable') ? $product->get_children() : [$product->get_id()];
    $unpriced = array_filter($children, static fn ($id) => (float) wc_get_product($id)->get_regular_price() <= 0);
    if (! $children || $unpriced) {
        $receipt['refused'][] = [$key, count($unpriced) . ' variation(s) without a price'];
        continue;
    }
    $product->set_status('publish');
    $product->save();
    $receipt['published'][] = [$key, $product->get_id()];
}
file_put_contents($receiptPath, wp_json_encode($receipt, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT));
echo wp_json_encode(['published' => count($receipt['published']), 'refused' => $receipt['refused']], JSON_UNESCAPED_UNICODE), PHP_EOL;
