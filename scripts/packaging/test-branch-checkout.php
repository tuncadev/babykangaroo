<?php
declare(strict_types=1);

namespace BabyKangaroo\Addons {
    class AddonRepository
    {
        public function entry($product, $id): array { return ['when' => []]; }
    }
}

namespace kirillbdev\WCUkrShipping\DB\Repositories {
    class CityRepository
    {
        public function getCityByRef($ref): array { return $ref === \FIXTURE_CITY ? ['description' => 'Київ'] : []; }
    }
    class WarehouseRepository
    {
        public function getWarehouseByRef($ref): array
        {
            return isset($GLOBALS['fixtureBranches'][$ref]) ? ['city_ref' => \FIXTURE_CITY, 'description' => $ref] : [];
        }
    }
}

namespace kirillbdev\WCUkrShipping\Dto\Shipping {
    class PUDO
    {
        public const PUDO_TYPE_WAREHOUSE = 'warehouse';
        public const PUDO_TYPE_LOCKER = 'locker';
    }
}

namespace Automattic\WooCommerce\StoreApi\Exceptions {
    class RouteException extends \RuntimeException
    {
        public function __construct(public string $reason, string $message, int $status) { parent::__construct($message, $status); }
    }
}

namespace {
    define('ABSPATH', __DIR__);
    define('ARRAY_A', 1);
    define('FIXTURE_CITY', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa');
    define('WCUS_WAREHOUSE_TYPE_REGULAR', 1);
    define('WCUS_WAREHOUSE_TYPE_CARGO', 2);
    define('WCUS_WAREHOUSE_TYPE_POSHTOMAT', 3);

    function pass(bool $success, string $label): void
    {
        if (!$success) { throw new RuntimeException($label); }
        echo "PASS: $label\n";
    }

    class FixtureDatabase
    {
        public string $prefix = '';
        private SQLite3 $db;

        public function __construct(array $branches)
        {
            $this->db = new SQLite3(':memory:');
            if (!$this->db->exec('CREATE TABLE wc_ukr_shipping_np_warehouses (ref TEXT, description TEXT, description_ru TEXT, city_ref TEXT, number INTEGER, warehouse_type INTEGER, place_max_weight_allowed INTEGER, total_max_weight_allowed INTEGER)')) {
                throw new RuntimeException('Could not create fixture directory');
            }
            foreach ($branches as $ref => [$type, $piece, $total]) {
                $sql = $this->prepare('INSERT INTO wc_ukr_shipping_np_warehouses VALUES (%s,%s,%s,%s,%d,%d,%d,%d)', [$ref, $ref, $ref, FIXTURE_CITY, isset($n) ? ++$n : ($n = 1), $type, $piece, $total]);
                if (!$this->db->exec($sql)) { throw new RuntimeException('Could not insert fixture branch'); }
            }
        }
        public function prepare(string $sql, array $parameters): string
        {
            return preg_replace_callback('/%[sdf]/', function ($match) use (&$parameters) {
                $value = array_shift($parameters);
                return $match[0] === '%s' ? "'" . $this->db->escapeString((string) $value) . "'" : (string) $value;
            }, $sql);
        }
        public function get_var(string $sql): mixed { return $this->db->querySingle($sql); }
        public function get_results(string $sql, int $output): array
        {
            $rows = [];
            $result = $this->db->query($sql);
            while ($row = $result->fetchArray(SQLITE3_ASSOC)) { $rows[] = $row; }
            return $rows;
        }
    }

    class WP_REST_Request
    {
        public function __construct(private array $data) {}
        public function get_param(string $key): mixed { return $this->data[$key] ?? null; }
    }
    class WP_REST_Response
    {
        public array $headers = [];
        public function __construct(public array $data) {}
        public function header(string $name, string $value): void { $this->headers[$name] = $value; }
    }
    class WC_Product
    {
        public function __construct(private array $metadata, private float $weight = 20) {}
        public function get_meta(string $key): mixed { return $this->metadata[$key] ?? []; }
        public function needs_shipping(): bool { return true; }
        public function get_parent_id(): int { return 0; }
        public function get_weight(): float { return $this->weight; }
    }
    class WC_Cart
    {
        public function __construct(private array $items) {}
        public function get_cart(): array { return $this->items; }
    }
    class WC_Order_Item_Shipping
    {
        public bool $saved = false;
        public array $meta = [];
        public function get_method_id(): string { return 'nova_poshta_shipping'; }
        public function delete_meta_data(string $key): void { unset($this->meta[$key]); }
        public function update_meta_data(string $key, mixed $value): void { $this->meta[$key] = $value; }
        public function save(): void { $this->saved = true; }
    }
    class WC_Order
    {
        public WC_Order_Item_Shipping $shipping;
        public function __construct() { $this->shipping = new WC_Order_Item_Shipping; }
        public function get_items(string $type): array { return $type === 'shipping' ? [$this->shipping] : []; }
        public function get_billing_first_name(): string { return 'Тест'; }
        public function get_billing_last_name(): string { return 'Приклад'; }
        public function update_meta_data(string $key, string $value): void {}
        public function calculate_totals(bool $tax): void {}
        public function __call(string $name, array $parameters): void {}
    }
    $enforcing = true;
    function get_option(string $name, mixed $default = null): mixed
    {
        return $name === 'bk_np_packed_branch_checkout' && $GLOBALS['enforcing'] ? '1' : $default;
    }
    function wc_format_localized_decimal(string $number): string { return $number; }
    function apply_filters(string $tag, mixed $default): mixed
    {
        if ($tag !== 'babykangaroo_cart_parcel') { throw new RuntimeException("Unexpected filter $tag"); }
        return $GLOBALS['fixtureParcel'];
    }

    $base = __DIR__ . '/../../wp/wp-content/mu-plugins/';
    foreach (['babykangaroo-packaging/Boxes.php','babykangaroo-packaging/PackagingRepository.php','babykangaroo-packaging/CartParcel.php','babykangaroo-nova-poshta/BranchEligibility.php','babykangaroo-nova-poshta/Directory.php','babykangaroo-nova-poshta/RestController.php','babykangaroo-nova-poshta/OrderDelivery.php','babykangaroo-nova-poshta/CourierFee.php'] as $source) {
        require $base . $source;
    }

    $fixtureBranches = ['ordinary' => [1, 30, 30], 'locker' => [3, 20, 20], 'freight' => [2, 1000, 0], 'freight-narrow' => [2, 45, 0]];
    $wpdb = new FixtureDatabase($fixtureBranches);
    $directory = new \BabyKangaroo\NovaPoshta\Directory;
    $rest = new \BabyKangaroo\NovaPoshta\RestController($directory);
    $packing = new \BabyKangaroo\Packaging\CartParcel(new \BabyKangaroo\Packaging\PackagingRepository(new \BabyKangaroo\Addons\AddonRepository));
    $checkout = new \BabyKangaroo\NovaPoshta\OrderDelivery($directory, new \BabyKangaroo\NovaPoshta\CourierFee);
    function box(float $weight, float $length, float $width, float $height): array
    {
        return compact('weight', 'length', 'width', 'height');
    }
    function cityPicker($rest, mixed $data): WP_REST_Response
    {
        return $rest->branches(new WP_REST_Request(['city' => FIXTURE_CITY, 'checkout' => '1', 'packed' => json_encode($data)]));
    }
    function refs(WP_REST_Response $response): array { return array_column($response->data['items'], 'ref'); }
    function attempt($checkout, string $ref, array $pack, ?string $expected): void
    {
        $GLOBALS['fixtureParcel'] = $pack;
        $order = new WC_Order;
        $request = new WP_REST_Request(['payment_data' => [['key' => 'bk_np_city', 'value' => FIXTURE_CITY], ['key' => 'bk_np_branch', 'value' => $ref],
            ['key' => 'packed', 'value' => '{"forged":"ignored"}']]]);
        try {
            $checkout->update($order, $request);
            pass($expected === null && $order->shipping->saved && $order->shipping->meta['wcus_warehouse_ref'] === $ref, "$ref checkout saves the selected eligible branch");
        } catch (\Automattic\WooCommerce\StoreApi\Exceptions\RouteException $e) {
            pass($e->reason === $expected && $e->getCode() === 400 && !$order->shipping->saved, "$ref checkout fails closed before shipping writes: ".$e->reason);
        }
    }

    $product = new WC_Product(['_bk_packaging' => [box(55,175,80,12)], '_bk_addon_packaging' => [
        ['addon'=>'pillow','when'=>[],'boxes'=>[box(1,35,35,10)]],
        ['addon'=>'light','when'=>[],'boxes'=>[box(1,10,10,10)]],
    ]]);
    $fixtureParcel = $packing->forCart(new WC_Cart([['data'=>$product,'quantity'=>1,'bk_addons'=>['pillow','light']]]));
    pass($fixtureParcel['weight'] === 57.0 && $fixtureParcel['place'] === 55.0 && $fixtureParcel['boxes'] === 3, 'real packing rolls up supplied base and both selected add-on boxes');
    $listing = cityPicker($rest, $fixtureParcel['branchRequirements']);
    pass(refs($listing) === ['freight'] && $listing->headers['Cache-Control'] === 'private, no-store', 'actual picker returns only freight that fits, without exposing a stale public cache');
    attempt($checkout, 'freight', $fixtureParcel, null);
    attempt($checkout, 'ordinary', $fixtureParcel, 'babykangaroo_np_branch_too_small');
    attempt($checkout, 'locker', $fixtureParcel, 'babykangaroo_np_branch_too_small');
    attempt($checkout, 'freight-narrow', $fixtureParcel, 'babykangaroo_np_branch_too_small');

    $light = new WC_Product(['_bk_packaging'=>[box(8,50,30,20)]]);
    $fixtureParcel = $packing->forCart(new WC_Cart([['data'=>$light,'quantity'=>1]]));
    pass(refs(cityPicker($rest, $fixtureParcel['branchRequirements'])) === ['ordinary','locker','freight','freight-narrow'], 'compatible light cart keeps all matching branch types');
    attempt($checkout, 'ordinary', $fixtureParcel, null);
    attempt($checkout, 'locker', $fixtureParcel, null);
    foreach ([box(20,130,30,10),box(20,110,65,25)] as $dimensions) {
        $special = new WC_Product(['_bk_packaging'=>[$dimensions]]);
        $fixtureParcel = $packing->forCart(new WC_Cart([['data'=>$special,'quantity'=>1]]));
        pass(!in_array('ordinary', refs(cityPicker($rest, $fixtureParcel['branchRequirements'])), true), 'the same picker excludes a nonmatching ordinary branch for size or volumetric weight');
        attempt($checkout, 'ordinary', $fixtureParcel, 'babykangaroo_np_branch_too_small');
    }
    $fixtureParcel = $packing->forCart(new WC_Cart([['data'=>$light,'quantity'=>4]]));
    pass($fixtureParcel['weight'] === 32.0 && refs(cityPicker($rest, $fixtureParcel['branchRequirements'])) === ['freight','freight-narrow'], 'expanded quantity enforces ordinary waybill total independently of the individual place');
    $fixtureParcel = $packing->forCart(new WC_Cart([['data'=>$light,'quantity'=>1,'bk_addons'=>['missing']]]));
    pass($fixtureParcel['branchRequirements'] === null && refs(cityPicker($rest, null)) === [], 'unknown add-on geometry never falls back to an unfiltered checkout picker');
    attempt($checkout, 'ordinary', $fixtureParcel, 'babykangaroo_np_packaging_unknown');
    $fixtureParcel = $packing->forCart(new WC_Cart([['data'=>new WC_Product([]),'quantity'=>1]]));
    pass($fixtureParcel['weight'] === 20.0 && $fixtureParcel['branchRequirements'] === null, 'an actual fallback weight is retained for quotes but does not prove dimensions');
    attempt($checkout, 'freight', $fixtureParcel, 'babykangaroo_np_packaging_unknown');
    pass(refs(cityPicker($rest, ['count'=>1,'actual'=>8,'piece'=>8,'volumetric'=>4,'dimensions'=>[20,30,10]])) === [], 'malformed picker input never returns all branches');
    $enforcing = false;
    $fixtureParcel = $packing->forCart(new WC_Cart([['data'=>new WC_Product([]),'quantity'=>1]]));
    pass($fixtureParcel['packedBranchCheckout'] === false && $fixtureParcel['branchRequirements'] === null, 'missing rollout option advertises legacy checkout and does not invent package dimensions');
    attempt($checkout, 'ordinary', $fixtureParcel, null);
}
