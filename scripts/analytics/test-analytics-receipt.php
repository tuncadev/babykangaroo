<?php
declare(strict_types=1);

// Synthetic saved-order API fixtures only: no WordPress bootstrap, DB, provider or filesystem writes.
define('ABSPATH', __DIR__ . '/');

final class WC_Order_Item_Product
{
    public function __construct(private mixed $parent = 101, private mixed $variation = 0,
        private mixed $qty = 1, private mixed $total = '100.00') {}
    public function get_product_id(): mixed { return $this->parent; }
    public function get_variation_id(): mixed { return $this->variation; }
    public function get_quantity(): mixed { return $this->qty; }
    public function get_total(): mixed { return $this->total; }
    public function get_subtotal(): never { throw new RuntimeException('Never read pre-discount price'); }
    public function get_name(): never { throw new RuntimeException('Never read arbitrary names'); }
    public function get_meta(): never { throw new RuntimeException('Never read arbitrary metadata'); }
}
final class WC_Order_Item_Fee
{
    public function __construct(private mixed $total) {}
    public function get_total(): mixed { return $this->total; }
    public function get_name(): never { throw new RuntimeException('Never read fee names'); }
}

final class WC_Order
{
    public function __construct(private array $data = []) {}
    public function get_currency(): mixed { return $this->data['currency'] ?? 'UAH'; }
    public function has_status(string $status): bool { return ($this->data['status'] ?? 'processing') === $status; }
    public function get_total_refunded(): mixed { return $this->data['refunded'] ?? '0.00'; }
    public function get_refunds(): mixed { return $this->data['refunds'] ?? []; }
    public function get_total(): mixed { return $this->data['total'] ?? '100.00'; }
    public function get_shipping_total(): mixed { return $this->data['shipping'] ?? '0.00'; }
    public function get_total_tax(): mixed { return $this->data['tax'] ?? '0.00'; }
    public function get_items(string $type): mixed {
        return match($type) {
            'line_item' => $this->data['products'] ?? [44 => new WC_Order_Item_Product()],
            'fee' => $this->data['fees'] ?? [],
            default => throw new RuntimeException('Unexpected order item type'),
        };
    }
    public function get_discount_total(): never { throw new RuntimeException('Never subtract coupon twice'); }
    public function get_order_key(): never { throw new RuntimeException('Never read order secret'); }
    public function get_billing_email(): never { throw new RuntimeException('Never read customer data'); }
    public function save(): never { throw new RuntimeException('Never mutate the order'); }
}
require dirname(__DIR__, 2) . '/wp/wp-content/mu-plugins/babykangaroo-payments/AnalyticsReceipt.php';
use BabyKangaroo\Payments\AnalyticsReceipt;

$count = 0;
function check(string $label, mixed $expected, mixed $actual): void {
    global $count;
    if ($expected !== $actual) {
        fwrite(STDERR, "FAIL: ".$label."\n");
        exit(1);
    }
    ++$count;
}
function project(array $data = []): ?array { return AnalyticsReceipt::forOrder(new WC_Order($data)); }
function rejected(string $label, array $data): void { check($label, null, project($data)); }

$base = ['version' => 1, 'currency' => 'UAH', 'merchandiseMinor' => 10000, 'shippingMinor' => 0,
    'taxMinor' => 0, 'feeMinor' => 0, 'items' => [['itemId' => '101', 'quantity' => 1, 'netLineMinor' => 10000]]];
check('minimal simple order', $base, project());
check('currency exact, trailing zero precision', $base, project(['total' => '100.000000', 'refunded' => 0.0]));
check('draft mathematical projection is not payment status determination', $base, project(['status' => 'pending']));
check('free coupon zero amount is valid math', ['version' => 1, 'currency' => 'UAH', 'merchandiseMinor' => 0,
    'shippingMinor' => 0, 'taxMinor' => 0, 'feeMinor' => 0,
    'items' => [['itemId' => '101', 'quantity' => 1, 'netLineMinor' => 0]]],
    project(['total' => 0, 'products' => [new WC_Order_Item_Product(total: '0.0')]]));
check('variant numeric ID, exact net line, repeated IDs preserved, shipping/tax and signed fees separated',
    ['version' => 1, 'currency' => 'UAH', 'merchandiseMinor' => 13334, 'shippingMinor' => 2000,
        'taxMinor' => 765, 'feeMinor' => 275, 'items' => [
            ['itemId' => '202', 'quantity' => 3, 'netLineMinor' => 10001],
            ['itemId' => '202', 'quantity' => 1, 'netLineMinor' => 3333],
        ]], project(['products' => [
            8 => new WC_Order_Item_Product(101, 202, 3, '100.0100'), 17 => new WC_Order_Item_Product(101, 202, 1, '33.33')],
            'shipping' => '20.00', 'tax' => '7.65', 'fees' => [new WC_Order_Item_Fee('5.00'), new WC_Order_Item_Fee('-2.25')],
            'total' => '163.74']));
check('negative aggregate fee retained', -100, project(['total' => 99, 'fees' => [new WC_Order_Item_Fee('-1.00')]])['feeMinor'] ?? null);

foreach ([
    'unsupported currency' => ['currency' => 'USD'],
    'full refunded status' => ['status' => 'refunded'],
    'partial refund amount' => ['refunded' => '0.01'],
    'zero-value refund row' => ['refunds' => [new stdClass()]],
    'negative refund amount' => ['refunded' => '-1'],
    'invalid refund amount' => ['refunded' => 'unknown'],
    'gross mismatch' => ['total' => '100.01'],
    'unsupported fractional gross' => ['total' => '100.001'],
    'non-numeric gross' => ['total' => 'not-money'],
    'scientific notation' => ['total' => '1e2'],
    'oversized gross' => ['total' => '10000000000.00'],
    'nonfinite gross' => ['total' => INF],
    'boolean value' => ['total' => true],
    'negative shipping' => ['shipping' => '-1.00'],
    'negative tax' => ['tax' => '-1.00'],
    'gross tax fractional' => ['tax' => '0.001'],
    'non-list products' => ['products' => new stdClass()],
    'empty products' => ['products' => []],
    'unsupported line type' => ['products' => [new stdClass()]],
    'missing product ID' => ['products' => [new WC_Order_Item_Product(parent: 0)]],
    'invalid variation ID' => ['products' => [new WC_Order_Item_Product(variation: -1)]],
    'fractional quantity' => ['products' => [new WC_Order_Item_Product(qty: 1.5)]],
    'zero quantity' => ['products' => [new WC_Order_Item_Product(qty: 0)]],
    'excess quantity' => ['products' => [new WC_Order_Item_Product(qty: 10000)]],
    'negative product line' => ['products' => [new WC_Order_Item_Product(total: '-100')]],
    'sub-cent product line' => ['products' => [new WC_Order_Item_Product(total: '100.0001')]],
    'unknown fee type' => ['fees' => [new stdClass()]],
    'non-list fees' => ['fees' => 'invalid'],
    'sub-cent fee' => ['fees' => [new WC_Order_Item_Fee('0.001')]],
    'too many items' => ['products' => array_fill(0, 201, new WC_Order_Item_Product())],
    'too many fees' => ['fees' => array_fill(0, 201, new WC_Order_Item_Fee(0))],
] as $label => $data) {
    rejected($label, $data);
}
echo "$count synthetic receipt projector checks passed\n";
