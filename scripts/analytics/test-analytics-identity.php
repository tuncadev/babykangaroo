<?php
declare(strict_types=1);
namespace {
    define('ABSPATH', '/synthetic-fixture-only/');
    final class WP_REST_Request {
        public function __construct(private string $body, private array $headers) {}
        public function get_body(): string { return $this->body; }
        public function get_header(string $key): string { return $this->headers[$key] ?? ''; }
    }
    final class WP_REST_Response {
        public array $headers = [];
        public function __construct(public array $data, public int $status) {}
        public function header(string $k, string $v): void { $this->headers[$k]=$v; }
    }
    final class WC_Order {
        public function __construct(public int $id=101, public string $key='wc_order_SYNTHETIC', public string $number='ORDER101', public string $status='processing', public bool $test=false, public string $outcome='paid') {}
        public function get_id(): int { return $this->id; }
        public function get_type(): string { return 'shop_order'; }
        public function get_order_key(): string { return $this->key; }
        public function get_order_number(): string { return $this->number; }
        public function has_status(array $s): bool { return in_array($this->status,$s,true); }
        public function get_refunds(): array { return []; }
        public function get_billing_email(): string { $GLOBALS['contactReads']++; return ' Synthetic.Fixture@GMAIL.COM '; }
        public function get_billing_phone(): string { $GLOBALS['contactReads']++; return '0500000000'; }
        public function get_billing_first_name(): string { $GLOBALS['contactReads']++; return 'Synthetic'; }
        public function get_billing_last_name(): string { $GLOBALS['contactReads']++; return 'Fixture'; }
        public function get_billing_country(): string { $GLOBALS['contactReads']++; return 'UA'; }
    }
    function wc_get_order(int $id): WC_Order|false { $GLOBALS['lookups']++; return $GLOBALS['order']; }
    function get_option(string $k, string $default=''): string { return $GLOBALS['secret']; }
    final class FixtureWpdb {
        public string $options='wp_options';
        public function esc_like(string $value): string { return $value; }
        public function prepare(string $sql,...$args): array { return [$sql,$args]; }
        public function get_col(array $q): array {
            [$sql,$args]=$q;[, $now,$limit]=$args;
            return array_slice(array_keys(array_filter($GLOBALS['options'],static fn($expiry)=>is_numeric($expiry)&&(int)$expiry<=$now)),0,$limit);
        }
        public function query(array $q): int|false {
            [$sql,$args]=$q;[$option,$value]=$args;
            if (str_starts_with($sql,'INSERT IGNORE')) {
                if (isset($GLOBALS['options'][$option])) return 0;
                $GLOBALS['options'][$option]=$value;return 1;
            }
            if (str_starts_with($sql,'DELETE')) {
                if(!isset($GLOBALS['options'][$option]))return 0;
                $stored=$GLOBALS['options'][$option];
                if(str_contains($sql,'CAST(')?(is_numeric($stored)&&(int)$stored<=(int)$value):$stored===$value){
                    unset($GLOBALS['options'][$option]);return 1;
                }
                return 0;
            }
            throw new \LogicException('Unexpected SQL');
        }
    }
    function wp_cache_delete(string $key,string $group): bool { return true; }
    function add_filter(string $hook,callable $fn,int $priority=10,int $args=1): void { $GLOBALS['filters'][$hook]=$fn; }
    function wp_schedule_single_event(int $time,string $hook,array $args): bool {
        $GLOBALS['scheduled'][]=[$time,$hook,$args]; return $GLOBALS['scheduleOk'];
    }
    function add_action(string $hook, callable $fn): void { $GLOBALS['actions'][$hook]=$fn; }
    function wp_remote_post(...$args): never { throw new \LogicException('network forbidden'); }
}
namespace BabyKangaroo\Payments {
    final class OrderPayments {
        public function view(\WC_Order $o): array { return ['test'=>$o->test,'outcome'=>$o->outcome]; }
    }
}
namespace {
    use BabyKangaroo\Payments\{AnalyticsIdentity,OrderPayments};
    require dirname(__DIR__,2).'/wp/wp-content/mu-plugins/babykangaroo-payments/AnalyticsIdentity.php';
    $GLOBALS['wpdb']=new FixtureWpdb();$GLOBALS['options']=[]; $GLOBALS['scheduled']=[]; $GLOBALS['actions']=[]; $GLOBALS['scheduleOk']=true;
    $GLOBALS['secret']='fake-secret-only'; $GLOBALS['order']=new WC_Order(); $GLOBALS['contactReads']=0; $GLOBALS['lookups']=0;
    $checks=0;
    function check(bool $ok,string $msg): void { if (!$ok) throw new \RuntimeException($msg); $GLOBALS['checks']++; }
    function payload(array $extra=[]): array { return array_replace(['id'=>101,'key'=>'wc_order_SYNTHETIC','eventId'=>'purchase-ORDER101','lane'=>'google','marketing'=>true,'nonce'=>bin2hex(random_bytes(16))],$extra); }
    function request(array $body,int $offset=0,?string $prefix='analytics-identity.v1.',?string $secret=null): WP_REST_Request {
        $raw=json_encode($body,JSON_THROW_ON_ERROR);$time=(string)(time()+$offset);
        return new WP_REST_Request($raw,['x_babykangaroo_time'=>$time,'x_babykangaroo_signature'=>hash_hmac('sha256',$prefix.$time.'.'.$raw,$secret??$GLOBALS['secret'])]);
    }
    $api=new AnalyticsIdentity(new OrderPayments()); $api->register();
    $g=request(payload());$r=$api->identity($g);
    check($r->status===200,'google authorized');check($r->headers===['Cache-Control'=>'private, no-store'],'private no store');
    $hashes=(array)$r->data['hashes'];
    check($hashes===['em'=>hash('sha256','syntheticfixture@gmail.com'),'ph'=>hash('sha256','+380500000000')],'Google exact provider normalization');
    check(array_keys($r->data)===['id','eventId','lane','hashes'],'only exact binding and hashes');
    $reads=$GLOBALS['contactReads'];check($api->identity($g)->status===409,'atomic signed nonce replay');check($GLOBALS['contactReads']===$reads,'replay no contact read');
    $m=$api->identity(request(payload(['lane'=>'meta'])));$hashes=(array)$m->data['hashes'];
    check($m->status===200,'meta authorized');check($hashes['em']===hash('sha256','synthetic.fixture@gmail.com'),'Meta dot preserved');check($hashes['ph']===hash('sha256','380500000000'),'Meta digits no plus');
    check($hashes['country']===hash('sha256','ua'),'Meta saved country');check(!isset($hashes['raw']),'no raw');
    if(function_exists('mb_strtolower'))check($hashes['fn']===hash('sha256','synthetic')&&$hashes['ln']===hash('sha256','fixture'),'Meta names');
    foreach([request(payload(),-61),request(payload(),61),request(payload(),0,''),request(payload(),0,'analytics-identity.v1.','wrong-secret')] as $bad){
        $reads=$GLOBALS['contactReads'];$lookups=$GLOBALS['lookups'];$r=$api->identity($bad);
        check($r->status===403,'bad service signature or stale clock');check($GLOBALS['contactReads']===$reads&&$GLOBALS['lookups']===$lookups,'no unauthorized lookup');
    }
    foreach([['marketing'=>false],['marketing'=>'true'],['lane'=>'other'],['id'=>'101'],['nonce'=>'bad'],['extra'=>'bad']] as $bad){
        $reads=$GLOBALS['contactReads'];$lookups=$GLOBALS['lookups'];check($api->identity(request(payload($bad)))->status===400,'malformed signed request');
        check($GLOBALS['contactReads']===$reads&&$GLOBALS['lookups']===$lookups,'no malformed lookup');
    }
    foreach([['key'=>'wc_order_WRONGKEY'],['id'=>202],['eventId'=>'purchase-OTHER']] as $bad){
        $reads=$GLOBALS['contactReads'];check($api->identity(request(payload($bad)))->status===404,'wrong key/id/event');check($GLOBALS['contactReads']===$reads,'no mismatched contact read');
    }
    foreach([new WC_Order(test:true),new WC_Order(status:'failed'),new WC_Order(outcome:'pending')] as $order){
        $GLOBALS['order']=$order;$reads=$GLOBALS['contactReads'];check($api->identity(request(payload()))->status===404,'ineligible order');check($GLOBALS['contactReads']===$reads,'no ineligible read');
    }
    $GLOBALS['order']=new WC_Order();$GLOBALS['scheduleOk']=false;$n=count($GLOBALS['options']);
    check($api->identity(request(payload()))->status===503,'cleanup schedule failure fails closed');check(count($GLOBALS['options'])===$n,'failed claim rolled back');
    $GLOBALS['scheduleOk']=true;
    [$expiry,$hook,$args]=$GLOBALS['scheduled'][0];check($expiry>=time()+100,'expiry beyond signed window');
    ($GLOBALS['actions'][$hook])(...$args);check(isset($GLOBALS['options'][$args[0]]),'early cleanup cannot release nonce');
    $GLOBALS['options'][$args[0]]=(string)(time()-1);
    ($GLOBALS['actions'][$hook])(...$args);check(!isset($GLOBALS['options'][$args[0]]),'expired cleanup releases nonce claim');
    $GLOBALS['options']['critical']='x';($GLOBALS['actions'][$hook])('critical');check(isset($GLOBALS['options']['critical']),'cleanup cannot remove unrelated options');
    $saved=$GLOBALS['secret'];$GLOBALS['secret']='';check($api->identity(request(payload(),0,'analytics-identity.v1.',$saved))->status===403,'missing service secret fails closed');
    echo "$checks synthetic analytics identity assertions passed\n";
}
