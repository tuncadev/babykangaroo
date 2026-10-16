<?php
/**
 * WordPress options as JSON for deploy/wp-settings.sh (runs locally and on the server through wp eval-file).
 *
 *   wp eval-file wp-options.php get <option> [<option>…]         {"option": value|null, …}
 *   wp eval-file wp-options.php apply <changes.json> <receipt.json> [dry-run]
 *
 * changes.json: {"items": [{"option", "before", "after"}]}. An item is applied only when the current value still
 * equals "before" (stale guard); null "after" deletes the option. The receipt holds before and after per option.
 */
if (!defined('ABSPATH')) {
    exit(1);
}

$mode = $args[0] ?? '';
$missing = new stdClass();

if ($mode === 'get') {
    $values = [];
    foreach (array_slice($args, 1) as $name) {
        $value = get_option($name, $missing);
        $values[$name] = $value === $missing ? null : $value;
    }
    echo wp_json_encode($values, JSON_UNESCAPED_UNICODE), PHP_EOL;
    return;
}

if ($mode === 'apply') {
    $plan = json_decode((string) file_get_contents($args[1] ?? ''), true);
    if (!is_array($plan) || !isset($plan['items'])) {
        WP_CLI::error('Cannot read the changes file.');
    }
    $dry = ($args[3] ?? '') === 'dry-run';
    $receipt = [];
    $problems = 0;
    foreach ($plan['items'] as $item) {
        $current = get_option($item['option'], $missing);
        $current = $current === $missing ? null : $current;
        if (wp_json_encode($current) !== wp_json_encode($item['before'])) {
            WP_CLI::warning("{$item['option']}: changed since the plan, skipped");
            $problems++;
            continue;
        }
        if (!$dry) {
            $item['after'] === null ? delete_option($item['option']) : update_option($item['option'], $item['after']);
            $receipt[] = ['option' => $item['option'], 'before' => $item['before'], 'after' => $item['after']];
        }
        WP_CLI::log(($dry ? 'ok ' : 'set ') . $item['option']);
    }
    if (!$dry) {
        file_put_contents($args[2] ?? 'receipt.json', wp_json_encode(['items' => $receipt], JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT));
        wp_cache_flush();
    }
    $problems ? WP_CLI::error("{$problems} problem(s)", false) : WP_CLI::success(count($plan['items']) . ' option(s) ' . ($dry ? 'checked' : 'applied'));
    return;
}

WP_CLI::error('Usage: get <option…> | apply <changes.json> <receipt.json> [dry-run]');
