<?php
declare(strict_types=1);
/** Synthetic WPDB-shaped fixture, no WordPress bootstrap, credentials, DB or network. */
require_once __DIR__.'/../../wp/wp-content/themes/babykangaroo/src/classes/Autoloader.php';
BabyKangaroo\Classes\Autoloader::register(__DIR__.'/../../wp/wp-content/themes/babykangaroo/src');
use BabyKangaroo\Modules\Homepage\WordPressVariantMediaMetadataSource as Reader;
use BabyKangaroo\Modules\Homepage\VariantMediaSourceSnapshot as Snapshot;
$root=sys_get_temp_dir().'/bk-media-fixture-'.bin2hex(random_bytes(8));if (!mkdir($root,0700)) { throw new RuntimeException('fixture directory unavailable'); }
register_shutdown_function(static function()use($root){foreach(['1.webp','2.webp','link.webp'] as $name){if(is_file($root.'/'.$name)||is_link($root.'/'.$name)){unlink($root.'/'.$name);}}rmdir($root);});
file_put_contents($root.'/1.webp','synthetic first');file_put_contents($root.'/2.webp','synthetic extra');symlink($root.'/2.webp',$root.'/link.webp');
function row(string $role,int $id,int $parent,string $type,string $status,string $mime,int $mid,string $key,string $value):array{return ['role'=>$role,'object_id'=>(string)$id,'post_parent'=>(string)$parent,'post_type'=>$type,'post_status'=>$status,'post_mime_type'=>$mime,'meta_id'=>(string)$mid,'meta_key'=>$key,'meta_value'=>$value];}
final class FixtureDb {
 public string $posts='fixture_posts';public string $postmeta='fixture_postmeta';public string $last_error='';public int $queries=0;public array $args=[];public array $variation=[];public array $parent=[];public array $attachments=[];public ?Closure $onQuery=null;
 public function __construct(string $root){$meta=['_sku'=>'SYNTHETIC-A','_bk_viorina_key'=>'variant:fixture:A','_bk_viorina_variant'=>'A','_bk_viorina_record'=>'1','_bk_viorina_source_sha256'=>str_repeat('a',64),'_bk_viorina_gallery_ids'=>serialize([1,2]),'attribute_color'=>'blue'];foreach($meta as $k=>$v){$this->variation[]=row('variation',11,10,'product_variation','publish','',count($this->variation)+1,$k,$v);}$this->parent=[row('parent',10,0,'product','publish','',20,'_product_attributes',serialize(['color'=>['name'=>'Color','value'=>'blue | red','position'=>0,'is_visible'=>1,'is_variation'=>1,'is_taxonomy'=>0]]))];foreach([1,2] as $i){$this->attachments[]=row('attachment',$i,10,'attachment','inherit','image/webp',30+$i,'_wp_attached_file',$i.'.webp');$this->attachments[]=row('attachment',$i,10,'attachment','inherit','image/webp',40+$i,'_bk_viorina_image_hash',hash_file('sha256',$root.'/'.$i.'.webp'));}}
 public function prepare(string $sql,mixed ...$args):string{$this->args=$args;if(!str_starts_with($sql,'WITH matches AS (SELECT')||!str_contains($sql,'BINARY k.meta_value=BINARY %s')||preg_match('/\b(?:INSERT|DELETE|UPDATE|ALTER|DROP|COMMIT|ROLLBACK)\b/i',$sql)){throw new RuntimeException('unexpected non-read query');}return $sql;}
 public function get_results(string $q,string $mode):array{++$this->queries;if($this->onQuery){($this->onQuery)($this);}if($mode!=='ARRAY_A'||($this->args[0]??null)!=='variant:fixture:A'){throw new RuntimeException('bad target');}if(str_contains($q,"o.role='parent'")){if($this->args!==['variant:fixture:A',1,2]){throw new RuntimeException('unscoped attachment params');}return $this->project(array_merge($this->variation,$this->parent,$this->attachments));}if($this->args!==['variant:fixture:A']){throw new RuntimeException('bad first scope');}return $this->project($this->variation);}
 private function project(array $rows):array{foreach($rows as &$r){$n=strlen($r['meta_value']);$r['meta_value_bytes']=(string)$n;$cap=strtolower($r['meta_key'])==='_product_attributes'?65536:(strtolower($r['meta_key'])==='_bk_viorina_gallery_ids'?16384:4096);if($n>$cap){$r['meta_value']=null;}}unset($r);return $rows;}
}
function fixture(string $root,?Closure $clock=null):array{$db=new FixtureDb($root);$e=(object)['server'=>'fixture-primary','schema'=>'fixture-schema','session'=>'fixture-connection','dedicated'=>true,'read_only'=>true,'autocommit'=>true,'outside_transaction'=>true,'no_reconnect'=>true,'innodb_statement_snapshot'=>true,'query_filters_absent'=>true,'errors_suppressed'=>true,'bounded_query_io'=>true,'immutable_uploads_snapshot'=>true,'uploads_root'=>$root,'environment'=>'fixture-local','posts'=>'fixture_posts','postmeta'=>'fixture_postmeta'];$reader=new Reader($db,static fn($d)=> (array)$e,static fn($name)=>strtolower($name),'fixture-local',$root,$clock);return [$db,$e,$reader,new Snapshot($reader,'fixture-local')];}
$checks=0;$key='variant:fixture:A';function check(bool $ok,string $label):void{global $checks;++$checks;if(!$ok){throw new RuntimeException($label);}}
[$db,$e,$r,$snap]=fixture($root);$good=$snap->read($key);check($good!==null&&$db->queries===2&&array_column($good['source']['gallery'],'attachment_id')===[1,2]&&$good['source']['direct_attachment_id']===null,'scoped coherent positive snapshot');
check($snap->read($key)===$good&&$db->queries===4,'repeat reads fresh coherent statement');
foreach(['shared','readwrite','transaction','reconnect','noninnodb','query filters','unbounded io','mutable uploads','wrong uploads root','wrong env','raw errors','wrong table'] as $case){[$db,$e,$r,$snap]=fixture($root);switch($case){case 'shared':$e->dedicated=false;break;case 'readwrite':$e->read_only=false;break;case 'transaction':$e->outside_transaction=false;break;case 'reconnect':$e->no_reconnect=false;break;case 'noninnodb':$e->innodb_statement_snapshot=false;break;case 'query filters':$e->query_filters_absent=false;break;case 'unbounded io':$e->bounded_query_io=false;break;case 'mutable uploads':$e->immutable_uploads_snapshot=false;break;case 'wrong uploads root':$e->uploads_root='/other';break;case 'wrong env':$e->environment='other';break;case 'raw errors':$e->errors_suppressed=false;break;case 'wrong table':$e->postmeta='other';break;}check($snap->read($key)===null&&$db->queries===0,$case.' refuses before query');}
foreach(['session drift','discovery drift','duplicate variant','duplicate alias','parent duplicate','parent draft','missing canonical attr','unexpected alias','wrong attr domain','taxonomy','attachment missing','attachment duplicate','attachment wrong mime','attachment hash mismatch','path traversal','symlink','absolute path','remote path','DB error'] as $case){[$db,$e,$r,$snap]=fixture($root);switch($case){
case 'session drift':$db->onQuery=static function($db)use($e){$e->session='changed';};break;
case 'discovery drift':$db->onQuery=static function($db){if($db->queries===2){$db->variation[0]['meta_value']='SYNTHETIC-B';}};break;
case 'duplicate variant':$extra=$db->variation[0];$extra['object_id']='12';$extra['meta_id']='99';$db->variation[]=$extra;break;
case 'duplicate alias':$extra=$db->variation[1];$extra['meta_id']='99';$extra['meta_key']='_BK_VIORINA_KEY';$db->variation[]=$extra;break;
case 'parent duplicate':$db->parent[]=$db->parent[0];break;
case 'parent draft':$db->parent[0]['post_status']='draft';break;
case 'missing canonical attr':array_pop($db->variation);break;
case 'unexpected alias':$extra=end($db->variation);$extra['meta_id']='99';$extra['meta_key']='attribute_Color';$db->variation[]=$extra;break;
case 'wrong attr domain':$db->variation[6]['meta_value']='green';break;
case 'taxonomy':$a=unserialize($db->parent[0]['meta_value']);$a['color']['is_taxonomy']=1;$db->parent[0]['meta_value']=serialize($a);break;
case 'attachment missing':array_pop($db->attachments);break;
case 'attachment duplicate':$db->attachments[]=$db->attachments[0];break;
case 'attachment wrong mime':$db->attachments[0]['post_mime_type']='application/pdf';break;
case 'attachment hash mismatch':$db->attachments[1]['meta_value']=str_repeat('9',64);break;
case 'path traversal':$db->attachments[0]['meta_value']='../1.webp';break;
case 'symlink':$db->attachments[2]['meta_value']='link.webp';break;
case 'absolute path':$db->attachments[0]['meta_value']=$root.'/1.webp';break;
case 'remote path':$db->attachments[0]['meta_value']='https://invalid.example/1.webp';break;
case 'DB error':$db->last_error='synthetic private error';break;
}check($snap->read($key)===null&&$r->attachment(1)===[],$case.' holds, no cached evidence');}
[$db,$e,$r,$snap]=fixture($root);$first=$snap->read($key);$attrs=unserialize($db->parent[0]['meta_value']);$attrs['color']['value']='blue | red | green';$db->parent[0]['meta_value']=serialize($attrs);$next=$snap->read($key);check($next!==null&&$next['fingerprint']!==$first['fingerprint'],'parent domain raw metadata drift bound');
[$db,$e,$r,$snap]=fixture($root);$first=$snap->read($key);$db->attachments[0]['meta_id']='99';$next=$snap->read($key);check($next!==null&&$next['fingerprint']!==$first['fingerprint'],'attachment raw meta row drift bound');
// SQL value projection and cumulative metadata budget, even with distinct exact keys.
[$db,$e,$r,$snap]=fixture($root);$db->variation[0]['meta_value']=str_repeat('x',4097);check($snap->read($key)===null&&$db->queries===1&&$r->attachment(1)===[],'oversized raw metadata projected null, no final read');
[$db,$e,$r,$snap]=fixture($root);$db->parent[0]['meta_value']=str_repeat('x',65537);check($snap->read($key)===null&&$db->queries===2&&$r->attachment(1)===[],'oversized parent raw metadata held');
[$db,$e,$r,$snap]=fixture($root);for($i=1;$i<=70;$i++){$db->variation[]=row('variation',11,10,'product_variation','publish','',100+$i,'attribute_fixture_'.$i,str_repeat('x',4096));}check($snap->read($key)===null&&$db->queries===1,'aggregate metadata budget rejects before final read');
$clock=(object)['ns'=>100];[$db,$e,$r,$snap]=fixture($root,static fn()=>$clock->ns);$db->onQuery=static function($db)use($clock){$clock->ns+=6_000_000_000;};check($snap->read($key)===null&&$db->queries===1&&$r->attachment(1)===[],'elapsed deadline after blocking query holds');
$clock=(object)['ns'=>100];[$db,$e,$r,$snap]=fixture($root,static fn()=>$clock->ns);$db->onQuery=static function($db)use($clock){$clock->ns=99;};check($snap->read($key)===null&&$db->queries===1,'nonmonotonic clock holds');
// Both sparse fixture files are below the per-file cap, but combined 34 MiB is not allowed.
foreach([1,2] as $i){$f=fopen($root.'/'.$i.'.webp','c+b');if(!$f||!ftruncate($f,17*1024*1024)){throw new RuntimeException('sparse fixture unavailable');}fclose($f);}
[$db,$e,$r,$snap]=fixture($root);check($snap->read($key)===null&&$db->queries===2&&$r->attachment(1)===[],'aggregate byte cap rejects second asset, no partial evidence');
echo "WordPress variant media reader: $checks synthetic checks passed\n";
