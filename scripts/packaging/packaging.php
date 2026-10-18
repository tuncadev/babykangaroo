<?php
/**
 * Manufacturer packaging (boxes) into the babykangaroo-packaging mu-plugin, by Viorina key (never post ID).
 *
 *   wp eval-file packaging.php plan desired.json plan.json          what would change here (read-only)
 *   wp eval-file packaging.php dry-run plan.json [statuses]          check every item is still as planned
 *   wp eval-file packaging.php apply plan.json receipt.json [statuses]   write; statuses default ready,check,included
 *   wp eval-file packaging.php readback plan.json [statuses]         compare the site with the plan
 *   wp eval-file packaging.php rollback receipt.json                 restore the before-values (skips items edited since)
 *
 * desired.json comes from build.py. A variable product whose variations all ship in the same boxes gets them on
 * the parent (variations inherit); otherwise each variation gets its own. Add-on boxes are found through the
 * add-on price entry's source cell (same price-list row). Missing data is listed, never guessed.
 * WooCommerce weight/size follow through the plugin's WooSync, exactly as when saving in the admin.
 */
if (!defined('ABSPATH')) {
    exit(1);
}
use BabyKangaroo\Addons\AddonRepository;
use BabyKangaroo\Packaging\Boxes;
use BabyKangaroo\Packaging\PackagingRepository;
use BabyKangaroo\Packaging\WooSync;

if (!class_exists(PackagingRepository::class) || !class_exists(AddonRepository::class)) {
    WP_CLI::error('The babykangaroo-packaging and babykangaroo-addons mu-plugins must be active.');
}
$mode = $args[0] ?? '';
$addons = new AddonRepository();
$repository = new PackagingRepository($addons);
$sync = new WooSync($repository);

function bk_read(string $path): array
{
    $data = json_decode((string) file_get_contents($path), true);
    is_array($data) || WP_CLI::error("Cannot read $path");
    return $data;
}

function bk_write(string $path, array $data): void
{
    file_put_contents($path, wp_json_encode($data, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE)) !== false || WP_CLI::error("Cannot write $path");
}

/** Same reading as the supplier tools: sizes compare by their digits (ELIT 1550*700 was renamed 1500*700), text by letters. */
function bk_norm(string $value): string
{
    $value = mb_strtolower(trim($value));
    preg_match_all('/\d+/', $value, $digits);
    if ($digits[0]) {
        $key = implode('-', $digits[0]);
        return $key === '1550-700' ? '1500-700' : $key;
    }
    return preg_replace('/[^a-zа-яіїєґ]/u', '', $value);
}

/** Variation attributes as label => value (term names for taxonomy attributes). */
function bk_attributes(WC_Product_Variation $variation): array
{
    $result = [];
    foreach ($variation->get_attributes() as $slug => $value) {
        if (taxonomy_exists($slug) && ($term = get_term_by('slug', $value, $slug))) {
            $value = $term->name;
        }
        $result[mb_strtolower(trim(wc_attribute_label($slug, wc_get_product($variation->get_parent_id()))))] = (string) $value;
    }
    return $result;
}

function bk_matches(array $when, array $attributes): bool
{
    foreach ($when as $name => $value) {
        if (!isset($attributes[mb_strtolower(trim((string) $name))]) || bk_norm($attributes[mb_strtolower(trim((string) $name))]) !== bk_norm((string) $value)) {
            return false;
        }
    }
    return true;
}

/** @return array<string, WC_Product> parent products by Viorina key */
function bk_products(): array
{
    $found = [];
    foreach (wc_get_products(['limit' => -1, 'status' => ['publish', 'draft', 'pending', 'private'], 'type' => ['simple', 'variable']]) as $product) {
        $key = (string) $product->get_meta('_bk_viorina_key');
        if ($key !== '') {
            $found[$key] = $product;
        }
    }
    return $found;
}

function bk_variation(WC_Product $parent, string $key): ?WC_Product_Variation
{
    foreach ($parent->get_children() as $id) {
        $variation = wc_get_product($id);
        if ($variation instanceof WC_Product_Variation && (string) $variation->get_meta('_bk_viorina_key') === $key) {
            return $variation;
        }
    }
    return null;
}

function bk_addon_list(PackagingRepository $repository, WC_Product $parent, string $addon, array $when): ?array
{
    foreach ($repository->addonLists($parent) as $list) {
        if ($list['addon'] === $addon && PackagingRepository::sameWhen((array) ($list['when'] ?? []), $when)) {
            return ['boxes' => Boxes::sanitize((array) $list['boxes']), 'included' => !empty($list['included'])];
        }
    }
    return null;
}

/** The current value of one plan item. */
function bk_current(PackagingRepository $repository, array $parents, array $item): mixed
{
    $parent = $parents[$item['product']] ?? null;
    if (!$parent) {
        return '__missing__';
    }
    if ($item['kind'] === 'product') {
        return $repository->own($parent);
    }
    if ($item['kind'] === 'variation') {
        $variation = bk_variation($parent, $item['variation']);
        return $variation ? $repository->own($variation) : '__missing__';
    }
    return bk_addon_list($repository, $parent, $item['addon'], (array) $item['when']);
}

function bk_selected(array $plan, string $statuses): array
{
    $wanted = array_filter(explode(',', $statuses));
    return array_values(array_filter($plan['changes'], static fn (array $item): bool => in_array($item['status'], $wanted, true)));
}

function bk_snapshot(PackagingRepository $repository, WC_Product $product): array
{
    $data = ['packaging' => $product->get_meta(PackagingRepository::META), 'weight' => $product->get_weight('edit'),
             'length' => $product->get_length('edit'), 'width' => $product->get_width('edit'), 'height' => $product->get_height('edit')];
    if (!$product->is_type('variation')) {
        $data['addon_packaging'] = $product->get_meta(PackagingRepository::ADDON_META);
    }
    return $data;
}

if ($mode === 'plan') {
    [$desiredPath, $planPath] = [$args[1] ?? '', $args[2] ?? ''];
    $desired = bk_read($desiredPath);
    $parents = bk_products();
    $changes = [];
    $missing = [];
    $add = static function (array $item, $before) use (&$changes): void {
        $after = $item['kind'] === 'addon' ? ['boxes' => $item['boxes'], 'included' => $item['included']] : $item['boxes'];
        if ($before != $after) {
            $changes[] = $item + ['before' => $before, 'after' => $after];
        }
    };
    foreach ($desired['products'] as $key => $spec) {
        $parent = $parents[$key] ?? null;
        if (!$parent) {
            $missing[] = ['product' => $key, 'reason' => 'not in this shop'];
            continue;
        }
        $rows = $spec['rows'];
        $name = $parent->get_name();
        if ($parent->is_type('variable')) {
            $targets = [];
            foreach ($parent->get_children() as $id) {
                $variation = wc_get_product($id);
                if (!$variation instanceof WC_Product_Variation) {
                    continue;
                }
                $attributes = bk_attributes($variation);
                $row = null;
                foreach ($rows as $candidate) {
                    if (bk_matches((array) $candidate['when'], $attributes)) {
                        $row = $candidate;
                        break;
                    }
                }
                $targets[] = ['variation' => $variation, 'row' => $row];
            }
            $usable = array_filter($targets, static fn (array $t): bool => $t['row'] && in_array($t['row']['status'], ['ready', 'check'], true));
            foreach ($targets as $t) {
                if (!$t['row'] || !in_array($t['row']['status'], ['ready', 'check'], true)) {
                    $missing[] = ['product' => $key, 'name' => $name, 'variation' => (string) $t['variation']->get_meta('_bk_viorina_key'),
                                  'reason' => $t['row'] ? $t['row']['note'] : 'no price-list row for this variation'];
                }
            }
            $distinct = array_unique(array_map(static fn (array $t): string => wp_json_encode($t['row']['boxes']), $usable));
            if ($usable && count($usable) === count($targets) && count($distinct) === 1) {
                $row = reset($usable)['row'];
                $add(['kind' => 'product', 'product' => $key, 'name' => $name, 'status' => $row['status'], 'cell' => $row['cell'], 'note' => $row['note'], 'boxes' => $row['boxes']], $repository->own($parent));
                foreach ($targets as $t) {  // all inherit the parent's boxes
                    $add(['kind' => 'variation', 'product' => $key, 'name' => $name, 'variation' => (string) $t['variation']->get_meta('_bk_viorina_key'),
                          'status' => $row['status'], 'cell' => $row['cell'], 'note' => 'inherits the product', 'boxes' => []], $repository->own($t['variation']));
                }
            } else {
                foreach ($usable as $t) {
                    $add(['kind' => 'variation', 'product' => $key, 'name' => $name, 'variation' => (string) $t['variation']->get_meta('_bk_viorina_key'),
                          'label' => implode(', ', bk_attributes($t['variation'])), 'status' => $t['row']['status'], 'cell' => $t['row']['cell'],
                          'note' => $t['row']['note'], 'boxes' => $t['row']['boxes']], $repository->own($t['variation']));
                }
            }
        } else {
            $row = $rows[0] ?? null;
            if ($row && in_array($row['status'], ['ready', 'check'], true)) {
                $add(['kind' => 'product', 'product' => $key, 'name' => $name, 'status' => $row['status'], 'cell' => $row['cell'], 'note' => $row['note'], 'boxes' => $row['boxes']], $repository->own($parent));
            } else {
                $missing[] = ['product' => $key, 'name' => $name, 'reason' => $row['note'] ?? 'no price-list row'];
            }
        }
        foreach ($addons->forProduct($parent) as $addon) {
            foreach ($addon['prices'] ?? [] as $entry) {
                $ref = (string) ($entry['cells']['cost'] ?? $entry['cells']['retail'] ?? '');
                $cell = preg_match('/^(.+)![A-Z]+(\d+)$/u', $ref, $m) ? $desired['cells']["{$m[1]}!{$m[2]}"] ?? null : null;
                $when = (array) ($entry['when'] ?? []);
                $label = $addon['label'] . ($when ? ' (' . implode(', ', $when) . ')' : '');
                if (!$cell || !in_array($cell['status'], ['ready', 'included'], true)) {
                    $missing[] = ['product' => $key, 'name' => $name, 'addon' => $label, 'reason' => $cell ? $cell['note'] : "no packaging at $ref"];
                    continue;
                }
                $add(['kind' => 'addon', 'product' => $key, 'name' => $name, 'addon' => $addon['id'], 'label' => $label, 'when' => $when,
                      'status' => $cell['status'], 'cell' => $ref, 'note' => $cell['note'], 'boxes' => $cell['boxes'], 'included' => $cell['status'] === 'included'],
                     bk_addon_list($repository, $parent, $addon['id'], $when));
            }
        }
    }
    $code = substr(hash('sha256', (string) wp_json_encode(array_map(static fn (array $c): array => [$c['kind'], $c['product'], $c['variation'] ?? '', $c['addon'] ?? '', $c['when'] ?? [], $c['after']], $changes))), 0, 6);
    bk_write($planPath, ['code' => $code, 'site' => home_url(), 'planned_at' => gmdate('c'), 'changes' => $changes, 'missing' => $missing]);
    $counts = array_count_values(array_map(static fn (array $c): string => $c['kind'] . ':' . $c['status'], $changes));
    WP_CLI::log(wp_json_encode(['code' => $code, 'changes' => count($changes), 'by' => $counts, 'missing' => count($missing)], JSON_UNESCAPED_UNICODE));
    return;
}

if ($mode === 'dry-run' || $mode === 'readback') {
    $plan = bk_read($args[1] ?? '');
    $parents = bk_products();
    $bad = [];
    $items = bk_selected($plan, $args[2] ?? 'ready,check,included');
    foreach ($items as $item) {
        $current = bk_current($repository, $parents, $item);
        $expected = $mode === 'dry-run' ? $item['before'] : $item['after'];
        if ($current != $expected) {
            $bad[] = trim("{$item['name']} {$item['kind']} " . ($item['variation'] ?? '') . ' ' . ($item['label'] ?? ''));
        }
    }
    WP_CLI::log(wp_json_encode(['mode' => $mode, 'checked' => count($items), 'differ' => count($bad), 'items' => array_slice($bad, 0, 30)], JSON_UNESCAPED_UNICODE));
    $bad && $mode === 'dry-run' ? WP_CLI::halt(1) : null;
    return;
}

if ($mode === 'apply') {
    [$planPath, $receiptPath] = [$args[1] ?? '', $args[2] ?? ''];
    $plan = bk_read($planPath);
    $parents = bk_products();
    $byProduct = [];
    foreach (bk_selected($plan, $args[3] ?? 'ready,check,included') as $item) {
        $byProduct[$item['product']][] = $item;
    }
    $receipt = ['code' => $plan['code'], 'site' => home_url(), 'applied_at' => gmdate('c'), 'products' => []];
    $skipped = [];
    $done = 0;
    foreach ($byProduct as $key => $items) {
        $parent = $parents[$key] ?? null;
        if (!$parent) {
            $skipped[] = $key;
            continue;
        }
        $entry = ['key' => $key, 'name' => $parent->get_name(), 'before' => ['product' => bk_snapshot($repository, $parent), 'variations' => []]];
        foreach ($parent->get_children() as $id) {
            if ($variation = wc_get_product($id)) {
                $entry['before']['variations'][(string) $variation->get_meta('_bk_viorina_key')] = bk_snapshot($repository, $variation);
            }
        }
        $lists = $repository->addonLists($parent);
        $parentChanged = false;
        foreach ($items as $item) {
            if (bk_current($repository, $parents, $item) != $item['before']) {
                $skipped[] = "{$item['name']} {$item['kind']} " . ($item['variation'] ?? $item['label'] ?? '');
                continue;
            }
            if ($item['kind'] === 'variation') {
                $variation = bk_variation($parent, $item['variation']);
                $repository->setOwn($variation, $item['after']);
                $variation->save();
            } elseif ($item['kind'] === 'product') {
                $repository->setOwn($parent, $item['after']);
                $parentChanged = true;
            } else {
                $lists = array_values(array_filter($lists, static fn (array $list): bool => !($list['addon'] === $item['addon'] && PackagingRepository::sameWhen((array) ($list['when'] ?? []), (array) $item['when']))));
                $lists[] = ['addon' => $item['addon'], 'when' => $item['when'], 'boxes' => $item['after']['boxes'], 'included' => $item['after']['included']];
                $repository->setAddonLists($parent, $lists);
                $parentChanged = true;
            }
            $done++;
        }
        // WooCommerce weight/size as the admin save does: parent first (clears inheriting variations), then own-box variations.
        if ($parentChanged) {
            $parent->save();
        }
        $parent = wc_get_product($parent->get_id());
        $sync->product($parent);
        $parent->save();
        foreach ($parent->get_children() as $id) {
            $variation = wc_get_product($id);
            if ($variation instanceof WC_Product_Variation) {
                $sync->variation($variation);
                $variation->save();
            }
        }
        if ($parent->is_type('variable')) {
            WC_Product_Variable::sync($parent->get_id());
        }
        wc_delete_product_transients($parent->get_id());
        $parent = wc_get_product($parent->get_id());
        $entry['after'] = ['product' => bk_snapshot($repository, $parent), 'variations' => []];
        foreach ($parent->get_children() as $id) {
            if ($variation = wc_get_product($id)) {
                $entry['after']['variations'][(string) $variation->get_meta('_bk_viorina_key')] = bk_snapshot($repository, $variation);
            }
        }
        $receipt['products'][] = $entry;
    }
    wp_cache_flush();
    bk_write($receiptPath, $receipt);
    WP_CLI::log(wp_json_encode(['applied' => $done, 'products' => count($receipt['products']), 'skipped' => $skipped], JSON_UNESCAPED_UNICODE));
    return;
}

if ($mode === 'rollback') {
    $receipt = bk_read($args[1] ?? '');
    $parents = bk_products();
    $restore = static function (WC_Product $product, array $values): void {
        foreach (['packaging' => PackagingRepository::META, 'addon_packaging' => PackagingRepository::ADDON_META] as $field => $meta) {
            if (array_key_exists($field, $values)) {
                $values[$field] ? $product->update_meta_data($meta, $values[$field]) : $product->delete_meta_data($meta);
            }
        }
        foreach (['weight', 'length', 'width', 'height'] as $field) {
            $product->{"set_$field"}($values[$field]);
        }
        $product->save();
    };
    $restored = 0;
    $skipped = [];
    foreach ($receipt['products'] as $entry) {
        $parent = $parents[$entry['key']] ?? null;
        if (!$parent || bk_snapshot($repository, $parent) != $entry['after']['product']) {
            $skipped[] = $entry['name'];  // changed since the apply
            continue;
        }
        foreach ($parent->get_children() as $id) {
            $variation = wc_get_product($id);
            $vkey = $variation ? (string) $variation->get_meta('_bk_viorina_key') : '';
            if ($variation && isset($entry['before']['variations'][$vkey]) && bk_snapshot($repository, $variation) == ($entry['after']['variations'][$vkey] ?? null)) {
                $restore($variation, $entry['before']['variations'][$vkey]);
            }
        }
        $restore($parent, $entry['before']['product']);
        if ($parent->is_type('variable')) {
            WC_Product_Variable::sync($parent->get_id());
        }
        wc_delete_product_transients($parent->get_id());
        $restored++;
    }
    wp_cache_flush();
    WP_CLI::log(wp_json_encode(['restored' => $restored, 'skipped' => $skipped], JSON_UNESCAPED_UNICODE));
    return;
}

WP_CLI::error('Usage: packaging.php <plan desired.json plan.json | dry-run plan.json [statuses] | apply plan.json receipt.json [statuses] | readback plan.json [statuses] | rollback receipt.json>');
