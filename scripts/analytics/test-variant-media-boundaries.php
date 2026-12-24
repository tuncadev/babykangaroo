<?php
declare(strict_types=1);
/** Offline synthetic fixtures only: no WP/database/provider calls. */
require_once __DIR__.'/../../wp/wp-content/themes/babykangaroo/src/classes/Autoloader.php';
BabyKangaroo\Classes\Autoloader::register(__DIR__.'/../../wp/wp-content/themes/babykangaroo/src');
use BabyKangaroo\Modules\Homepage\VariantExtraQuarantine as Policy;
use BabyKangaroo\Modules\Homepage\VariantMediaMetadataSource;
use BabyKangaroo\Modules\Homepage\VariantMediaSourceSnapshot as Snapshot;
use BabyKangaroo\Modules\Homepage\VariantMediaApprovalProvider;
use BabyKangaroo\Modules\Homepage\VariantMediaApprovalStore as Store;
function h(string $c):string{return str_repeat($c,64);}
final class Source implements VariantMediaMetadataSource {
    public array $row;public array $assets;public int $reads=0;public ?Closure $onRead=null;public bool $fail=false;
    public function __construct(public string $env='fixture-local'){
        $this->row=['environment'=>$env,'variation_id'=>11,'parent_id'=>10,'meta_rows'=>[]];
        $map=['_sku'=>'SYNTHETIC-A','_bk_viorina_key'=>'variant:fixture:A','_bk_viorina_variant'=>'A','_bk_viorina_record'=>'1','_bk_viorina_source_sha256'=>h('a'),'_bk_viorina_gallery_ids'=>serialize([1,2,3]),'attribute_color'=>'fixture-blue'];
        foreach($map as $k=>$v){$this->row['meta_rows'][]=['meta_id'=>count($this->row['meta_rows'])+1,'key'=>$k,'value'=>$v];}
        foreach([1,2,3] as $i){$this->assets[$i]=['environment'=>$env,'attachment_id'=>$i,'stored_sha256'=>h((string)$i),'actual_original_sha256'=>h((string)$i),'original_verified'=>true];}
    }
    public function set(string $key,string $value):void{foreach($this->row['meta_rows'] as &$m){if($m['key']===$key){$m['value']=$value;return;}}unset($m);$this->row['meta_rows'][]=['meta_id'=>100,'key'=>$key,'value'=>$value];}
    public function variation(string $key):array{++$this->reads;if($this->fail){throw new RuntimeException('synthetic hidden private detail');}if($this->onRead){($this->onRead)($this);}return $this->row;}
    public function attachment(int $id):array{return $this->assets[$id]??[];}
}
final class Approvals implements VariantMediaApprovalProvider {
    public ?string $bytes=null;public ?string $pointer=null;public bool $trusted=true;public int $reads=0;public ?Closure $onRead=null;
    public function set(array $generation):void{$this->bytes=Store::encodeGeneration($generation);$this->pointer=hash('sha256',$this->bytes);}
    public function activeDigest():?string{++$this->reads;if($this->onRead){($this->onRead)($this);}return $this->pointer;}
    public function verifiedGeneration(string $digest):?string{return $this->trusted&&$digest===$this->pointer?$this->bytes:null;}
}
function fixture():array{
    $src=new Source();$snap=new Snapshot($src,'fixture-local');$before=$snap->read('variant:fixture:A');if($before===null){throw new RuntimeException('invalid fixture');}
    $s=$before['source'];$policy=array_intersect_key($s,array_flip(['variant_key','variant_id','offer_sku','source_record','source_revision']))+['schema'=>1,'approved'=>true,'expected_direct_attachment_id'=>null,'expected_gallery_sha256'=>Policy::galleryDigest($s['gallery']),'exclude'=>[['position'=>2,'role'=>'extra','sha256'=>h('2')]]];
    $g=['schema'=>1,'environment'=>'fixture-local','scope_complete'=>true,'approval_receipt_sha256'=>h('f'),'protected_keys'=>[$s['variant_key']],'records'=>[['variant_key'=>$s['variant_key'],'snapshot_sha256'=>$before['fingerprint'],'evidence_receipt_sha256'=>h('e'),'policy'=>$policy]]];$a=new Approvals();$a->set($g);return [$src,$snap,$a,new Store($snap,$a,'fixture-local'),$g];
}
$checks=0;$key='variant:fixture:A';
function check(bool $ok,string $why):void{global $checks;++$checks;if(!$ok){throw new RuntimeException($why);}}
function hold(Store $store,string $want,bool $enabled=true):void{$r=$store->resolve('variant:fixture:A',$enabled);check($r['state']===$want&&$r['effective_gallery']===null&&!$r['exact_media_proven'],$want.': '.$r['state']);}
[$s,$snap,$a,$store,$g]=fixture();$sr=$s->reads;$ar=$a->reads;hold($store,'disabled',false);check($s->reads===$sr&&$a->reads===$ar,'disabled makes no reads');
$r=$store->resolve($key,true);check($r['state']==='quarantined'&&array_column($r['effective_gallery'],'position')===[1,3]&&!$r['exact_media_proven'],'exact approved scoped exclusion');
foreach(['duplicate key','duplicate id','missing gallery','empty thumbnail','zero thumbnail','malformed list','object','string IDs','trailing bytes','duplicate gallery','bad index','overflow','wildcard attr','missing attr','wrong env','wrong key','wrong asset env','wrong asset id','wrong asset bytes','unverified bytes','inspection throw'] as $case){
 [$s,$snap,$a,$store,$g]=fixture();
 switch($case){
 case 'duplicate key':$s->row['meta_rows'][]=['meta_id'=>999,'key'=>'_sku','value'=>'SYNTHETIC-A'];break;
 case 'duplicate id':$s->row['meta_rows'][1]['meta_id']=$s->row['meta_rows'][0]['meta_id'];break;
 case 'missing gallery':$s->row['meta_rows']=array_values(array_filter($s->row['meta_rows'],fn($m)=>$m['key']!=='_bk_viorina_gallery_ids'));break;
 case 'empty thumbnail':$s->set('_thumbnail_id','');break;
 case 'zero thumbnail':$s->set('_thumbnail_id','0');break;
 case 'malformed list':$s->set('_bk_viorina_gallery_ids','a:2:{i:0;i:1;}');break;
 case 'object':$s->set('_bk_viorina_gallery_ids','O:8:"stdClass":0:{}');break;
 case 'string IDs':$s->set('_bk_viorina_gallery_ids',serialize(['1','2']));break;
 case 'trailing bytes':$s->set('_bk_viorina_gallery_ids',serialize([1,2,3]).'x');break;
 case 'duplicate gallery':$s->set('_bk_viorina_gallery_ids',serialize([1,1,3]));break;
 case 'bad index':$s->set('_bk_viorina_gallery_ids','a:1:{i:1;i:1;}');break;
 case 'overflow':$s->set('_bk_viorina_gallery_ids','a:1:{i:0;i:9999999999999999999999999;}');break;
 case 'wildcard attr':$s->set('attribute_color','');break;
 case 'missing attr':$s->row['meta_rows']=array_values(array_filter($s->row['meta_rows'],fn($m)=>$m['key']!=='attribute_color'));break;
 case 'wrong env':$s->row['environment']='fixture-other';break;
 case 'wrong key':$s->set('_bk_viorina_key','variant:fixture:B');break;
 case 'wrong asset env':$s->assets[2]['environment']='fixture-other';break;
 case 'wrong asset id':$s->assets[2]['attachment_id']=20;break;
 case 'wrong asset bytes':$s->assets[2]['actual_original_sha256']=h('9');break;
 case 'unverified bytes':$s->assets[2]['original_verified']=false;break;
 case 'inspection throw':$s->fail=true;break;
 }
 hold($store,'hold_source');
}
foreach(['_bk_viorina_source_sha256'=>h('b'),'attribute_color'=>'fixture-red','_thumbnail_id'=>'1','_bk_viorina_gallery_ids'=>serialize([1,3,2]),'_sku'=>'SYNTHETIC-CHANGED'] as $k=>$v){[$s,$snap,$a,$store,$g]=fixture();$s->set($k,$v);hold($store,'hold_source_drift');}
[$s,$snap,$a,$store,$g]=fixture();$s->assets[2]['stored_sha256']=$s->assets[2]['actual_original_sha256']=h('9');hold($store,'hold_source_drift');
[$s,$snap,$a,$store,$g]=fixture();$s->row['variation_id']=22;hold($store,'hold_source_drift');
[$s,$snap,$a,$store,$g]=fixture();$s->row['meta_rows'][0]['meta_id']=999;hold($store,'hold_source_drift');
[$s,$snap,$a,$store,$g]=fixture();$a->trusted=false;hold($store,'hold_generation'); // arbitrary approved:true cannot substitute verified provider
[$s,$snap,$a,$store,$g]=fixture();$a->pointer=null;hold($store,'hold_generation');
[$s,$snap,$a,$store,$g]=fixture();$a->bytes.=' ';hold($store,'hold_generation');
[$s,$snap,$a,$store,$g]=fixture();$g['environment']='fixture-other';$a->set($g);hold($store,'hold_generation');
[$s,$snap,$a,$store,$g]=fixture();$g['scope_complete']=false;$a->set($g);hold($store,'hold_generation');
[$s,$snap,$a,$store,$g]=fixture();$g['records'][]=$g['records'][0];$a->set($g);hold($store,'hold_generation');
[$s,$snap,$a,$store,$g]=fixture();$g['protected_keys'][]=$key;$a->set($g);hold($store,'hold_generation');
[$s,$snap,$a,$store,$g]=fixture();$g['records']=[];$a->set($g);hold($store,'hold_missing_approval');
[$s,$snap,$a,$store,$g]=fixture();$g['records']=[];$g['protected_keys']=[];$a->set($g);$r=$store->resolve($key,true);check($r['state']==='no_override'&&!$r['exact_media_proven'],'trusted complete unprotected scope is not visual proof');
[$s,$snap,$a,$store,$g]=fixture();$a->onRead=function(Approvals $a){if($a->reads===2){$a->pointer=h('9');}};hold($store,'hold_drift');
[$s,$snap,$a,$store,$g]=fixture();$s->onRead=function(Source $s){if($s->reads===3){$s->set('attribute_color','fixture-red');}};hold($store,'hold_drift');
[$s,$snap,$a,$store,$g]=fixture();$a->bytes='{"schema":1,"schema":1}';$a->pointer=hash('sha256',$a->bytes);hold($store,'hold_generation');
[$s,$snap,$a,$store,$g]=fixture();$g['records'][0]['policy']['exclude'][0]['sha256']=h('3');$a->set($g);hold($store,'hold_position_role_or_hash');
[$s,$snap,$a,$store,$g]=fixture();$s->set('attribute_%d0%ba','fixture-blue');check($snap->read($key)!==null,'canonical escaped Woo attribute key supported without alias decoding');
[$s,$snap,$a,$store,$g]=fixture();$s->set('attribute_%xx','fixture-blue');hold($store,'hold_source');
echo "Variant media boundaries: $checks synthetic checks passed\n";
