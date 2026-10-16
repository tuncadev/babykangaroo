<?php
/**
 * Category slugs from Ukrainian names (owner decision 2026-10-16), transliterated by the Cyr2Lat plugin.
 *
 *   wp eval-file translit_slugs.php plan                    current slugs and the proposed ones (JSON)
 *   wp eval-file translit_slugs.php dry-run plan.json       check every item without saving
 *   wp eval-file translit_slugs.php apply plan.json receipt.json
 *   wp eval-file translit_slugs.php rollback receipt.json   restore the old slugs (skips terms edited since)
 *
 * Rule: a name with Cyrillic letters gives its own slug ("Ліжка-машинки" → lizhka-mashinki). Series names
 * (Drive, Teenager, Elit…) and names used more than once get the parent's name first
 * ("Шафи" + "Teenager" → shafi-teenager). Terms are matched by their current slug and name, never by ID,
 * and an item is skipped when either changed since the plan. "Uncategorized" is left alone.
 */
if (!defined('ABSPATH')) {
    exit(1);
}
if (!in_array('cyr2lat/cyr-to-lat.php', (array) get_option('active_plugins', []), true)) {
    WP_CLI::error('The Cyr2Lat plugin must be active.');
}

$mode = $args[0] ?? '';

function bk_terms(): array
{
    $terms = get_terms(['taxonomy' => 'product_cat', 'hide_empty' => false]);
    return is_wp_error($terms) ? [] : $terms;
}

function bk_find(string $slug): ?WP_Term
{
    $term = get_term_by('slug', $slug, 'product_cat');
    return $term instanceof WP_Term ? $term : null;
}

function bk_read(string $path): array
{
    $data = json_decode((string) file_get_contents($path), true);
    if (!is_array($data) || !isset($data['items'])) {
        WP_CLI::error("Cannot read {$path}");
    }
    return $data['items'];
}

if ($mode === 'plan') {
    $terms = bk_terms();
    $names = array_count_values(array_map(static fn (WP_Term $term) => mb_strtolower($term->name), $terms));
    $byId = [];
    foreach ($terms as $term) {
        $byId[$term->term_id] = $term;
    }
    $items = [];
    foreach ($terms as $term) {
        if ($term->slug === 'uncategorized') {
            continue;
        }
        $parent = $term->parent ? ($byId[$term->parent] ?? null) : null;
        $series = !preg_match('/\p{Cyrillic}/u', $term->name);
        $shared = $names[mb_strtolower($term->name)] > 1;
        $source = $parent && ($series || $shared) ? $parent->name . ' ' . $term->name : $term->name;
        $items[] = ['old' => $term->slug, 'name' => $term->name, 'parent' => $parent?->name ?? '', 'new' => sanitize_title($source)];
    }
    $counts = array_count_values(array_column($items, 'new'));
    foreach ($items as $item) {
        if ($counts[$item['new']] > 1) {
            WP_CLI::warning("Duplicate new slug {$item['new']} ({$item['name']})");
        }
    }
    echo wp_json_encode(['items' => $items], JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT), PHP_EOL;
    return;
}

if ($mode === 'dry-run' || $mode === 'apply') {
    $items = bk_read($args[1] ?? '');
    $receipt = [];
    $problems = 0;
    foreach ($items as $item) {
        $term = bk_find($item['old']);
        if (!$term || $term->name !== $item['name']) {
            $done = bk_find($item['new']);
            WP_CLI::warning($done && $done->name === $item['name'] ? "Already renamed: {$item['new']}" : "Missing or changed since the plan: {$item['old']} ({$item['name']})");
            $problems += $done ? 0 : 1;
            continue;
        }
        $taken = bk_find($item['new']);
        if ($taken && $taken->term_id !== $term->term_id) {
            WP_CLI::warning("Slug {$item['new']} already belongs to {$taken->name}");
            $problems++;
            continue;
        }
        if ($mode === 'apply') {
            $result = wp_update_term($term->term_id, 'product_cat', ['slug' => $item['new']]);
            if (is_wp_error($result)) {
                WP_CLI::warning("{$item['old']}: " . $result->get_error_message());
                $problems++;
                continue;
            }
            $after = get_term($term->term_id, 'product_cat');
            $receipt[] = ['name' => $item['name'], 'before' => $item['old'], 'after' => $after->slug];
        }
        WP_CLI::log(sprintf('%s %s → %s', $mode === 'apply' ? 'renamed' : 'ok', $item['old'], $item['new']));
    }
    if ($mode === 'apply') {
        file_put_contents($args[2] ?? 'receipt.json', wp_json_encode(['items' => $receipt], JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT));
        clean_term_cache(array_map(static fn (WP_Term $term) => $term->term_id, bk_terms()), 'product_cat');
        wp_cache_flush();
    }
    $problems ? WP_CLI::error("{$problems} problem(s)", false) : WP_CLI::success(count($items) . ' item(s) ' . ($mode === 'apply' ? 'applied' : 'checked'));
    return;
}

if ($mode === 'rollback') {
    $items = bk_read($args[1] ?? '');
    foreach ($items as $item) {
        $term = bk_find($item['after']);
        if (!$term || $term->name !== $item['name']) {
            WP_CLI::warning("Skipped (changed since apply): {$item['after']}");
            continue;
        }
        wp_update_term($term->term_id, 'product_cat', ['slug' => $item['before']]);
        WP_CLI::log("restored {$item['after']} → {$item['before']}");
    }
    wp_cache_flush();
    WP_CLI::success('Rollback finished');
    return;
}

WP_CLI::error('Usage: plan | dry-run plan.json | apply plan.json receipt.json | rollback receipt.json');
