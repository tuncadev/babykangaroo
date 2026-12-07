<?php
declare(strict_types=1);

/** Offline receipt-contract test; models WordPress query outcomes, never connects to a database. */
define('ABSPATH', __DIR__ . '/');

final class WP_REST_Request
{
    public function __construct(private readonly string $body) {}
    public function get_body(): string { return $this->body; }
}
final class WP_REST_Response
{
    public function __construct(public readonly array $body, public readonly int $status = 200) {}
}
final class DatabaseFixture
{
    public string $prefix = 'fixture_';
    public array $outcomes = [];
    public array $queries = [];
    public function prepare(string $sql, mixed ...$args): array { return [$sql, $args]; }
    public function query(array $statement): int|false
    {
        $this->queries[] = $statement;
        if (!$this->outcomes) { throw new RuntimeException('Unexpected query'); }
        return array_shift($this->outcomes);
    }
}

function wp_date(string $format): string { return gmdate($format, 1796572800); }
function get_post_type(int $id): string { return $id === 52 ? 'product_variation' : ($id === 51 ? 'product' : ''); }
function wp_get_post_parent_id(int $id): int { return $id === 52 ? 51 : 0; }
function sanitize_text_field(string $s): string { return strip_tags($s); }
function get_option(string $name, mixed $default = false): mixed
{
    return $name === 'bk_insights_settings' ? $GLOBALS['fixtureSettings'] : $default;
}
function same(mixed $expected, mixed $actual, string $label): void
{
    if ($expected !== $actual) { throw new RuntimeException($label); }
}

$root = dirname(__DIR__, 2) . '/wp/wp-content/mu-plugins/babykangaroo-insights/';
foreach (['Settings', 'Schema', 'Sources', 'StatsRepository', 'LiveVisitors', 'TrafficRepository', 'ProbeRepository', 'RestController'] as $class) {
    require $root . $class . '.php';
}
use BabyKangaroo\Insights\{LiveVisitors, ProbeRepository, RestController, Settings, StatsRepository, TrafficRepository};

$wpdb = new DatabaseFixture();
$fixtureSettings = [];
$settings = new Settings();
$c = new RestController($settings, new StatsRepository(), new LiveVisitors(), new TrafficRepository(), new ProbeRepository());
$source = ['group' => 'social', 'source' => 'instagram', 'campaign' => 'fixture', 'content' => 'reel-a', 'landing' => '/product/fixture', 'device' => 'desktop'];
$visit = ['type' => 'visit'] + $source;
$cart = ['type' => 'cart', 'product' => 52] + $source;
$cases = [
    ['accepted visit', $visit, [1], [], 1, false],
    ['failed visit write', $visit, [false], [], 0, false],
    ['accepted attributed cart', $cart, [1, 1], [], 1, false],
    ['failed product count', $cart, [false, 1], [], 0, false],
    ['failed source count', $cart, [1, false], [], 0, false],
    ['unattributed cart counts only on the product', ['type' => 'cart', 'product' => 52], [1], [], 1, false],
    ['disabled analytics is skipped', $visit, [], ['enabled' => false], 0, true],
    ['analytics exclusion is skipped', $visit, [], ['excluded_ips' => ['192.0.2.1']], 0, true],
];
foreach ($cases as [$label, $event, $outcomes, $fixtureSettings, $expected, $skipped]) {
    $wpdb->queries = [];
    $wpdb->outcomes = $outcomes;
    $r = $c->track(new WP_REST_Request(json_encode(['ip' => '192.0.2.1', 'events' => [$event]], JSON_THROW_ON_ERROR)));
    same($expected, $r->body['recorded'], $label);
    same($skipped, $r->body['skipped'] ?? false, $label . ' skipped');
    same(200, $r->status, $label . ' status');
    same(count($outcomes), count($wpdb->queries), $label . ' write count');
    if ($event['type'] === 'cart') {
        same(51, $wpdb->queries[0][1][1], $label . ' retains the parent product ID');
    }
}
same(400, $c->track(new WP_REST_Request('{'))->status, 'malformed body');
echo "Passed 9 receipt cases.\n";
