<?php
declare(strict_types=1);

/** Offline report labels and native Woo attribution contract; no WordPress, database or network. */
define('ABSPATH', __DIR__ . '/');

final class SessionFixture
{
    public array $values = [];
    public function get(string $key): mixed { return $this->values[$key] ?? null; }
    public function set(string $key, mixed $value): void { $this->values[$key] = $value; }
}
final class WC_Order
{
    public array $meta = [];
    public int $saves = 0;
    public function get_meta(string $key): mixed { return $this->meta[$key] ?? ''; }
    public function update_meta_data(string $key, mixed $value): void { $this->meta[$key] = $value; }
    public function save_meta_data(): void { $this->saves++; }
}

$wc = (object) ['session' => new SessionFixture()];
function WC(): object { return $GLOBALS['wc']; }
function get_option(string $key): array { return ['frontend_url' => 'https://example.invalid']; }
function home_url(): string { return 'https://example.invalid'; }
function untrailingslashit(string $value): string { return rtrim($value, '/'); }
function sanitize_text_field(string $value): string { return strip_tags($value); }
function same(mixed $expected, mixed $actual, string $label): void {
    if ($expected !== $actual) { throw new RuntimeException($label); }
}
$root = dirname(__DIR__, 2) . '/wp/wp-content/mu-plugins/babykangaroo-insights/';
require $root . 'Sources.php';
require $root . 'OrderAttribution.php';

use BabyKangaroo\Insights\{Sources, OrderAttribution};

same('Google (автомітки; місце показу невідоме)', Sources::source('google-shopping'), 'report source label neutral');
same('Маркетплейси та Google (автомітки)', Sources::group('shopping'), 'report group label acknowledges mixed traffic');
same('Маркетплейси та Google (автомітки)', Sources::GROUPS['shopping'][0], 'chart and filter group label neutral');
same('Google Ads', Sources::source('google-ads'), 'paid label unchanged');
same('Rozetka', Sources::source('rozetka'), 'marketplace source unchanged');

$attach = new OrderAttribution();
$base = ['campaign' => 'fixture', 'content' => 'reel', 'landing' => '/product/fixture', 'device' => 'desktop'];
foreach ([
    ['google-shopping', 'shopping', 'Google Покупки', 'Маркетплейси', 'referral'],
    ['rozetka', 'shopping', 'Rozetka', 'Маркетплейси', 'referral'],
    ['google-ads', 'ads', 'Google Ads', 'Реклама', 'utm'],
] as [$source, $group, $nativeSource, $nativeGroup, $type]) {
    WC()->session->set('bk_source', $base + ['source' => $source, 'group' => $group]);
    $order = new WC_Order();
    $attach->attach($order);
    same($source, $order->meta['_bk_source'], 'source key unchanged');
    same($group, $order->meta['_bk_source_group'], 'group key unchanged');
    same($nativeSource, $order->meta['_wc_order_attribution_utm_source'], 'native source unchanged');
    same($nativeGroup, $order->meta['_wc_order_attribution_utm_medium'], 'native group unchanged');
    same($type, $order->meta['_wc_order_attribution_source_type'], 'native type unchanged');
    same('fixture', $order->meta['_bk_campaign'], 'campaign unchanged');
    same(1, $order->saves, 'expected synthetic save only');
}
$existing = new WC_Order();
$existing->meta = ['_bk_source' => 'google-shopping', '_wc_order_attribution_utm_source' => 'Google Покупки'];
$original = $existing->meta;
WC()->session->set('bk_source', $base + ['source' => 'google-ads', 'group' => 'ads']);
$attach->attach($existing);
same($original, $existing->meta, 'existing order unchanged');
same(0, $existing->saves, 'existing order not rewritten');
echo "Passed 9 source label and native attribution cases.\n";
