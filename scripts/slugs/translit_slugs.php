<?php
/**
 * Slugs from Ukrainian names in the official Ukrainian transliteration (owner decisions 2026-10-16), using the
 * babykangaroo-transliteration mu-plugin through sanitize_title().
 *
 *   wp eval-file translit_slugs.php <categories|products> plan                       current and proposed slugs (JSON)
 *   wp eval-file translit_slugs.php <categories|products> dry-run plan.json          check every item, save nothing
 *   wp eval-file translit_slugs.php <categories|products> apply plan.json receipt.json
 *   wp eval-file translit_slugs.php <categories|products> rollback receipt.json      restore old slugs (skips items edited since)
 *
 * Categories: a name with Cyrillic letters gives its own slug ("Ліжка-машинки" → lizhka-mashynky); series names
 * (Drive, Teenager, Elit…) and names used more than once get the parent's name first (shafy-teenager).
 * Products (published, draft, pending, private): the slug comes from the title; equal titles get -2, -3… in the
 * order of their current slugs. Items are matched by their current slug and name/title, never by ID, and an
 * item is skipped when either changed since the plan. "Uncategorized" is left alone.
 */
if (!defined('ABSPATH')) {
    exit(1);
}
if (!function_exists('babykangaroo_transliterate')) {
    WP_CLI::error('The babykangaroo-transliteration mu-plugin must be active.');
}

$kind = $args[0] ?? '';
$mode = $args[1] ?? '';
if (!in_array($kind, ['categories', 'products'], true)) {
    WP_CLI::error('Usage: translit_slugs.php <categories|products> <plan | dry-run plan.json | apply plan.json receipt.json | rollback receipt.json>');
}

/** @return array{slug: string, name: string, id: int}|null */
function bk_find(string $kind, string $slug): ?array
{
    if ($kind === 'categories') {
        $term = get_term_by('slug', $slug, 'product_cat');
        return $term instanceof WP_Term ? ['slug' => $term->slug, 'name' => $term->name, 'id' => $term->term_id] : null;
    }
    $posts = get_posts(['post_type' => 'product', 'name' => $slug, 'post_status' => ['publish', 'draft', 'pending', 'private'], 'numberposts' => 1, 'suppress_filters' => true]);
    return $posts ? ['slug' => $posts[0]->post_name, 'name' => $posts[0]->post_title, 'id' => $posts[0]->ID] : null;
}

function bk_rename(string $kind, int $id, string $slug): string|WP_Error
{
    if ($kind === 'categories') {
        $result = wp_update_term($id, 'product_cat', ['slug' => $slug]);
        return is_wp_error($result) ? $result : get_term($id, 'product_cat')->slug;
    }
    $result = wp_update_post(['ID' => $id, 'post_name' => $slug], true);
    return is_wp_error($result) ? $result : get_post($id)->post_name;
}

function bk_plan(string $kind): array
{
    $items = [];
    if ($kind === 'categories') {
        $terms = get_terms(['taxonomy' => 'product_cat', 'hide_empty' => false]);
        $terms = is_wp_error($terms) ? [] : $terms;
        $names = array_count_values(array_map(static fn (WP_Term $term) => mb_strtolower($term->name), $terms));
        $byId = [];
        foreach ($terms as $term) {
            $byId[$term->term_id] = $term;
        }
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
        return $items;
    }
    $posts = get_posts(['post_type' => 'product', 'post_status' => ['publish', 'draft', 'pending', 'private'], 'numberposts' => -1, 'orderby' => 'name', 'order' => 'ASC', 'suppress_filters' => true]);
    $used = [];
    foreach ($posts as $post) {
        $base = sanitize_title($post->post_title);
        $slug = $base;
        for ($n = 2; isset($used[$slug]); $n++) {
            $slug = "{$base}-{$n}";
        }
        $used[$slug] = true;
        $items[] = ['old' => $post->post_name, 'name' => $post->post_title, 'status' => $post->post_status, 'new' => $slug];
    }
    return $items;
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
    $items = bk_plan($kind);
    foreach (array_count_values(array_column($items, 'new')) as $slug => $count) {
        if ($count > 1) {
            WP_CLI::warning("Duplicate new slug {$slug}");
        }
    }
    echo wp_json_encode(['kind' => $kind, 'items' => $items], JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT), PHP_EOL;
    return;
}

if ($mode === 'dry-run' || $mode === 'apply') {
    $items = bk_read($args[2] ?? '');
    $receipt = [];
    $problems = 0;
    foreach ($items as $item) {
        if ($item['old'] === $item['new']) {
            continue;
        }
        $current = bk_find($kind, $item['old']);
        if (!$current || $current['name'] !== $item['name']) {
            $done = bk_find($kind, $item['new']);
            $already = $done && $done['name'] === $item['name'];
            WP_CLI::warning($already ? "Already renamed: {$item['new']}" : "Missing or changed since the plan: {$item['old']} ({$item['name']})");
            $problems += $already ? 0 : 1;
            continue;
        }
        $taken = bk_find($kind, $item['new']);
        if ($taken && $taken['id'] !== $current['id']) {
            WP_CLI::warning("Slug {$item['new']} already belongs to {$taken['name']}");
            $problems++;
            continue;
        }
        if ($mode === 'apply') {
            $after = bk_rename($kind, $current['id'], $item['new']);
            if (is_wp_error($after)) {
                WP_CLI::warning("{$item['old']}: " . $after->get_error_message());
                $problems++;
                continue;
            }
            $receipt[] = ['name' => $item['name'], 'before' => $item['old'], 'after' => $after];
            if ($after !== $item['new']) {
                WP_CLI::warning("{$item['old']} became {$after} instead of {$item['new']}");
                $problems++;
            }
        }
        WP_CLI::log(sprintf('%s %s → %s', $mode === 'apply' ? 'renamed' : 'ok', $item['old'], $item['new']));
    }
    if ($mode === 'apply') {
        file_put_contents($args[3] ?? 'receipt.json', wp_json_encode(['kind' => $kind, 'items' => $receipt], JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT));
        wp_cache_flush();
    }
    $problems ? WP_CLI::error("{$problems} problem(s)", false) : WP_CLI::success(count($items) . ' item(s) ' . ($mode === 'apply' ? 'applied' : 'checked'));
    return;
}

if ($mode === 'rollback') {
    foreach (bk_read($args[2] ?? '') as $item) {
        $current = bk_find($kind, $item['after']);
        if (!$current || $current['name'] !== $item['name']) {
            WP_CLI::warning("Skipped (changed since apply): {$item['after']}");
            continue;
        }
        bk_rename($kind, $current['id'], $item['before']);
        WP_CLI::log("restored {$item['after']} → {$item['before']}");
    }
    wp_cache_flush();
    WP_CLI::success('Rollback finished');
    return;
}

WP_CLI::error('Unknown mode.');
