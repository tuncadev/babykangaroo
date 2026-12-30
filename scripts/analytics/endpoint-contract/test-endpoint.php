<?php
declare(strict_types=1);
// Standalone CLI only. Every order/gateway/response is an invented in-process fixture.
namespace {
    define('ABSPATH', '/synthetic-fixture-only/');
    final class WP_REST_Request {
        public function __construct(private array $params) {}
        public function get_param(string $key): mixed { return $this->params[$key] ?? null; }
    }
    final class WP_REST_Response {
        private array $headers = [];
        public function __construct(public array $data) {}
        public function header(string $name, string $value): void { $this->headers[$name] = $value; }
        public function snapshot(): array { return ['status'=>200,'data'=>$this->data,'headers'=>$this->headers]; }
    }
    final class WP_Error {
        public function __construct(public string $code, public string $message, public array $data) {}
        public function snapshot(): array { return ['status'=>$this->data['status'],'code'=>$this->code,'message'=>$this->message,'data'=>$this->data]; }
    }
    final class WC_Order_Item_Product {
        public function get_product_id(): int { return 501; }
        public function get_variation_id(): int { return 502; }
        public function get_quantity(): int { return 3; }
        public function get_total(): string { return '100.01'; }
    }
    final class WC_Order_Item_Fee {
        public function get_total(): string { return '-1.56'; }
    }
    final class WC_Order {
        public function __construct(public int $id=101, public string $key='wc_order_SYNTHETICA',
            public string $status='processing', public string $outcome='paid', public bool $test=false,
            public string $kind='shop_order', public bool $throwProjector=false, public bool $partialRefund=false,
            public bool $payable=false, public string $currency='UAH', public string $gross='123.45') {}
        public function get_id(): int { return $this->id; }
        public function get_order_key(): string { return $this->key; }
        public function get_type(): string { return $this->kind; }
        public function has_status(array|string $statuses): bool { return in_array($this->status,(array)$statuses,true); }
        public function needs_payment(): bool { return $this->payable; }
        public function get_currency(): string {
            $GLOBALS['calls']['projector']++;
            if ($this->throwProjector) throw new \RuntimeException('synthetic projector exception');
            return $this->currency;
        }
        public function get_total_refunded(): string { return $this->partialRefund ? '1.00' : '0.00'; }
        public function get_refunds(): array { return []; }
        public function get_total(): string { return $this->gross; }
        public function get_shipping_total(): string { return '20.00'; }
        public function get_total_tax(): string { return '5.00'; }
        public function get_items(string $kind): array { return $kind === 'line_item' ? [new WC_Order_Item_Product()] : [new WC_Order_Item_Fee()]; }
        public function update_status(...$args): never { throw new \LogicException('unexpected mutation attempted'); }
        public function add_order_note(...$args): never { throw new \LogicException('unexpected mutation attempted'); }
    }
    function wc_get_order(int $id): WC_Order|false {
        $GLOBALS['calls']['lookup']++;
        if (empty($GLOBALS['orders'])) throw new \LogicException('unexpected lookup');
        return array_shift($GLOBALS['orders']);
    }
    function wp_remote_get(...$args): never { throw new \LogicException('network forbidden'); }
    function wp_remote_post(...$args): never { throw new \LogicException('network forbidden'); }
}
namespace BabyKangaroo\Payments {
    final class BankTransfer {}
    final class SyntheticGateway {
        public function is_available(): bool { return true; }
        public function startPayment(\WC_Order $order): string { $GLOBALS['calls']['stubPay']++; return 'https://example.invalid/synthetic-payment'; }
    }
    final class OrderPayments {
        public function sync(\WC_Order $order): void { $GLOBALS['calls']['stubSync']++; } // no provider access
        public function gateway(\WC_Order $order): ?SyntheticGateway { return $order->payable ? new SyntheticGateway() : null; }
        public function view(\WC_Order $order): array {
            $GLOBALS['calls']['view']++;
            // Contract mirrors baseline original keys and uses no projector getters.
            return ['id'=>$order->id,'number'=>(string)$order->id,'outcome'=>$order->outcome,'status'=>$order->status,
                'total'=>(int)round((float)$order->gross*100),'currency'=>$order->currency,'method'=>'bk_synthetic','methodTitle'=>'Synthetic',
                'test'=>$order->test,'online'=>true,'installments'=>false,'bankAccounts'=>[]];
        }
    }
}
namespace {
    use BabyKangaroo\Payments\{BankTransfer,OrderPayments,RestController};
    $mode='candidate';
    require dirname(__DIR__, 3).'/wp/wp-content/mu-plugins/babykangaroo-payments/AnalyticsReceipt.php';
    require dirname(__DIR__, 3).'/wp/wp-content/mu-plugins/babykangaroo-payments/RestController.php';
    function check(bool $ok,string $label): void { if (!$ok) throw new \RuntimeException($label); $GLOBALS['checks']++; }
    function fixture(array $params,array $orders): array {
        $GLOBALS['orders']=$orders;
        $GLOBALS['calls']=['lookup'=>0,'stubSync'=>0,'stubPay'=>0,'view'=>0,'projector'=>0];
        $controller=new RestController(new OrderPayments(),new BankTransfer());
        $response=$controller->order(new WP_REST_Request($params))->snapshot();
        return ['response'=>$response,'calls'=>$GLOBALS['calls']];
    }
    $order=static fn(array $overrides=[]): WC_Order => new WC_Order(...$overrides);
    $base=['order'=>101,'key'=>'wc_order_SYNTHETICA','action'=>'sync','include_analytics_receipt'=>true];
    $cases=[
        'valid-paid'=>[$base,[$order(),$order()]],
        'valid-cod'=>[$base,[$order(['outcome'=>'accepted']),$order(['outcome'=>'accepted'])]],
        'valid-bank'=>[$base,[$order(['status'=>'on-hold','outcome'=>'bank']),$order(['status'=>'on-hold','outcome'=>'bank'])]],
        'view'=>[array_replace($base,['action'=>'view']),[$order(),$order()]],
        'pay-nonpayable'=>[array_replace($base,['action'=>'pay']),[$order()]],
        'pay-stub-redirect'=>[array_replace($base,['action'=>'pay']),[$order(['payable'=>true]),$order(['payable'=>true])]],
        'no-optin'=>[array_diff_key($base,['include_analytics_receipt'=>true]),[$order(),$order()]],
        'false-optin'=>[array_replace($base,['include_analytics_receipt'=>false]),[$order(),$order()]],
        'string-optin'=>[array_replace($base,['include_analytics_receipt'=>'true']),[$order(),$order()]],
        'unknown-action'=>[array_replace($base,['action'=>'x']),[$order(),$order()]],
        'absent-key'=>[array_diff_key($base,['key'=>true]),[$order()]],
        'empty-key'=>[array_replace($base,['key'=>'']),[$order()]],
        'wrong-key'=>[array_replace($base,['key'=>'wc_order_SYNTHETICB']),[$order()]],
        'missing-order'=>[$base,[false]],
        'pending'=>[$base,[$order(['status'=>'pending','outcome'=>'pending']),$order(['status'=>'pending','outcome'=>'pending'])]],
        'failed'=>[$base,[$order(['status'=>'failed','outcome'=>'failed']),$order(['status'=>'failed','outcome'=>'failed'])]],
        'cancelled'=>[$base,[$order(['status'=>'cancelled','outcome'=>'failed']),$order(['status'=>'cancelled','outcome'=>'failed'])]],
        'test'=>[$base,[$order(['test'=>true]),$order(['test'=>true])]],
        'offline-refunded-fallback'=>[$base,[$order(['status'=>'refunded','outcome'=>'accepted']),$order(['status'=>'refunded','outcome'=>'accepted'])]],
        'draft-fallback'=>[$base,[$order(['status'=>'checkout-draft','outcome'=>'accepted']),$order(['status'=>'checkout-draft','outcome'=>'accepted'])]],
        'other-type'=>[$base,[$order(['kind'=>'shop_order_refund']),$order(['kind'=>'shop_order_refund'])]],
        'partial-refund'=>[$base,[$order(['partialRefund'=>true]),$order(['partialRefund'=>true])]],
        'projector-throw'=>[$base,[$order(['throwProjector'=>true]),$order(['throwProjector'=>true])]],
        'invalid-currency'=>[$base,[$order(['currency'=>'USD']),$order(['currency'=>'USD'])]],
        'gross-mismatch'=>[$base,[$order(['gross'=>'123.44']),$order(['gross'=>'123.44'])]],
    ];
    if ($mode==='candidate') $cases += [
        'wrong-id'=>[$base,[$order(['id'=>202])]],
        'zero-id'=>[array_replace($base,['order'=>0]),[$order(['id'=>0])]],
        'rotated-key'=>[$base,[$order(),$order(['key'=>'wc_order_SYNTHETICB'])]],
        'reloaded-wrong-id'=>[$base,[$order(),$order(['id'=>202])]],
        'deleted-reload'=>[$base,[$order(),false]],
    ];
    $out=[];
    $eligible=['valid-paid','valid-cod','valid-bank'];
    $projectedButInvalid=['partial-refund','projector-throw','invalid-currency','gross-mismatch'];
    $denied=['absent-key','empty-key','wrong-key','missing-order','wrong-id','zero-id','rotated-key','reloaded-wrong-id','deleted-reload'];
    $firstDenied=['absent-key','empty-key','wrong-key','missing-order','wrong-id','zero-id'];
    $GLOBALS['checks']=0;
    foreach($cases as $name=>[$params,$orders]){
        $r=fixture($params,$orders);
        $receipt=$r['response']['data']['analyticsReceipt']??null;
        $expectedReceipt=$mode==='candidate'&&in_array($name,$eligible,true);
        check(($receipt!==null)===$expectedReceipt,$name.' receipt presence');
        $projected=$mode==='candidate'&&in_array($name,array_merge($eligible,$projectedButInvalid),true);
        check($r['calls']['projector']===(int)$projected,$name.' projector calls');
        if($expectedReceipt){
            check($receipt===['version'=>1,'currency'=>'UAH','merchandiseMinor'=>10001,'shippingMinor'=>2000,'taxMinor'=>500,'feeMinor'=>-156,'items'=>[['itemId'=>'502','quantity'=>3,'netLineMinor'=>10001]]],$name.' receipt allowlist/equality');
            check($r['response']['data']['total']===12345,$name.' original total remains gross');
        }
        if(in_array($name,$denied,true)) {
            check($r['response']['status']===404&&$r['response']['code']==='not_found',$name.' same 404');
            check($r['calls']['view']===0,$name.' no view');
        }
        if(in_array($name,$firstDenied,true)) check($r['calls']['stubSync']===0&&$r['calls']['stubPay']===0,$name.' unauthorized no action');
        if($r['response']['status']===200) check($r['response']['headers']===['Cache-Control'=>'no-store'],$name.' existing success no-store');
        $expectedSync=!in_array($name,$firstDenied,true)&&in_array($params['action'],['sync','pay'],true);
        check($r['calls']['stubSync']===(int)$expectedSync,$name.' existing sync once only');
        check($r['calls']['stubPay']===(int)($name==='pay-stub-redirect'),$name.' existing pay stub count');
        unset($r['response']['data']['analyticsReceipt']);
        unset($r['calls']['projector']);
        $out[$name]=$r;
    }
    // Output only invented data; parent comparison excludes intentionally stricter candidate cases.
    echo json_encode(['mode'=>$mode,'cases'=>count($cases),'assertions'=>$GLOBALS['checks'],'legacy'=>$out],JSON_THROW_ON_ERROR|JSON_UNESCAPED_UNICODE).PHP_EOL;
}
