<?php
declare(strict_types=1);
/** TEST ONLY: isolated, synthetic MySQL container via exact private Unix socket. */
if($argc!==6){throw new RuntimeException('fixture args required');}
[$_, $root,$sock,$schema,$uuid,$source]=$argv;
if(!preg_match('#^/tmp/bk227-[A-Za-z0-9]{8}$#D',$root)||realpath($root)!==$root||(fileperms($root)&0777)!==0700||$sock!==$root.'/socket/mysql.sock'||filetype($sock)!=='socket'||!preg_match('/^bk_media_fixture_[a-f0-9]{12}$/D',$schema)||!preg_match('/^[a-f0-9-]{36}$/D',$uuid)||realpath($source)!==$source){throw new RuntimeException('invalid fixture boundary');}
require_once $source.'/wp/wp-content/themes/babykangaroo/src/classes/Autoloader.php';
BabyKangaroo\Classes\Autoloader::register($source.'/wp/wp-content/themes/babykangaroo/src');
use BabyKangaroo\Modules\Homepage\WordPressVariantMediaMetadataSource as Reader;
use BabyKangaroo\Modules\Homepage\VariantMediaSourceSnapshot as Snapshot;
function connectTest(string $socket,string $user,?string $schema=null):PDO{return new PDO('mysql:unix_socket='.$socket.($schema===null?'':';dbname='.$schema).';charset=utf8mb4',$user,'',[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_EMULATE_PREPARES=>false,PDO::ATTR_STRINGIFY_FETCHES=>true,PDO::ATTR_PERSISTENT=>false,PDO::ATTR_TIMEOUT=>3,PDO::MYSQL_ATTR_MULTI_STATEMENTS=>false]);}
function check(bool $ok,string $label):void{global $checks;++$checks;if(!$ok){throw new RuntimeException('fixture failed: '.$label);}}
$checks=0;$admin=connectTest($sock,'root');$identity=$admin->query('SELECT @@server_uuid AS uuid, VERSION() AS version')->fetch(PDO::FETCH_ASSOC);
if($identity['uuid']!==$uuid||!str_starts_with($identity['version'],'8.4.')){throw new RuntimeException('unexpected synthetic server');}
$admin->exec("CREATE DATABASE `$schema` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");$admin->exec("USE `$schema`");
$admin->exec("CREATE TABLE fixture_posts(ID BIGINT UNSIGNED PRIMARY KEY,post_parent BIGINT UNSIGNED NOT NULL,post_type VARCHAR(32),post_status VARCHAR(32),post_mime_type VARCHAR(100)) ENGINE=InnoDB");
$admin->exec("CREATE TABLE fixture_postmeta(meta_id BIGINT UNSIGNED PRIMARY KEY,post_id BIGINT UNSIGNED NOT NULL,meta_key VARCHAR(255),meta_value LONGTEXT,KEY(post_id)) ENGINE=InnoDB");
$admin->exec("CREATE USER 'fixture_reader'@'localhost' IDENTIFIED BY ''");$admin->exec("GRANT SELECT ON `$schema`.* TO 'fixture_reader'@'localhost'");
$files=$root.'/uploads';if(!mkdir($files,0700)){throw new RuntimeException('fixture uploads unavailable');}
register_shutdown_function(static function()use($files){chmod($files,0700);foreach(['1.webp','2.webp','999.webp'] as $n){$p=$files.'/'.$n;if(is_file($p)){chmod($p,0600);unlink($p);}}rmdir($files);});
foreach([1,2,999] as $i){file_put_contents($files.'/'.$i.'.webp','synthetic asset '.$i);chmod($files.'/'.$i.'.webp',0400);}chmod($files,0500);
$pi=$admin->prepare('INSERT INTO fixture_posts VALUES(?,?,?,?,?)');foreach([[11,10,'product_variation','publish',''],[10,0,'product','publish',''],[12,10,'product_variation','publish',''],[1,10,'attachment','inherit','image/webp'],[2,10,'attachment','inherit','image/webp'],[999,0,'attachment','inherit','image/webp']] as $r){$pi->execute($r);}
$ins=$admin->prepare('INSERT INTO fixture_postmeta VALUES(?,?,?,?)');$map=['_sku'=>'SYNTHETIC-A','_bk_viorina_key'=>'variant:fixture:A','_bk_viorina_variant'=>'A','_bk_viorina_record'=>'1','_bk_viorina_source_sha256'=>str_repeat('a',64),'_bk_viorina_gallery_ids'=>serialize([1,2]),'attribute_color'=>'blue'];$i=0;foreach($map as $k=>$v){$ins->execute([++$i,11,$k,$v]);}
$attrs=['color'=>['name'=>'Color','value'=>'blue | red','position'=>0,'is_visible'=>1,'is_variation'=>1,'is_taxonomy'=>0]];$ins->execute([20,10,'_product_attributes',serialize($attrs)]);
foreach([1,2,999] as $i){$ins->execute([30+$i, $i,'_wp_attached_file',$i.'.webp']);$ins->execute([50+$i, $i,'_bk_viorina_image_hash',hash_file('sha256',$files.'/'.$i.'.webp')]);}
$ins->execute([100,12,'_bk_viorina_key','variant:fixture:B']);
$pdo=connectTest($sock,'fixture_reader',$schema);$pdo->exec('SET SESSION TRANSACTION READ ONLY');$pdo->exec('SET SESSION MAX_EXECUTION_TIME=2000');$grants=$pdo->query('SHOW GRANTS FOR CURRENT_USER')->fetchAll(PDO::FETCH_COLUMN);check(count(array_filter($grants,static fn($g)=>str_starts_with($g,'GRANT SELECT ON ')))===1&&count($grants)===2,'dedicated SELECT-only fixture grants');
$engines=$pdo->query('SELECT ENGINE FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN (\'fixture_posts\',\'fixture_postmeta\') ORDER BY TABLE_NAME')->fetchAll(PDO::FETCH_COLUMN);check($engines===['InnoDB','InnoDB'],'actual InnoDB tables');
final class ActualQueryFixture {
 public string $posts='fixture_posts';public string $postmeta='fixture_postmeta';public string $last_error='';public int $queries=0;public array $params=[];public array $resultIds=[];public int $rows=0;public array $projectedLengths=[];public ?Closure $afterQuery=null;
 public function __construct(public readonly PDO $pdo){}
 public function prepare(string $sql,mixed ...$params):string{
  if(!str_starts_with($sql,'WITH matches AS (SELECT')||!str_contains($sql,'BINARY k.meta_value=BINARY %s')||preg_match('/\b(?:INSERT|DELETE|UPDATE|ALTER|DROP|COMMIT|ROLLBACK)\b/i',$sql)){throw new RuntimeException('unexpected statement');}
  $i=0;$converted=preg_replace_callback('/%[sd]/',function($m)use(&$i,$params){$v=$params[$i++]??null;if(($m[0]==='%s'&&!is_string($v))||($m[0]==='%d'&&!is_int($v))){throw new RuntimeException('bad prepared argument');}return '?';},$sql);if($i!==count($params)){throw new RuntimeException('bad binding count');}$this->params=$params;return $converted;
 }
 public function get_results(string $sql,string $mode):array{
  ++$this->queries;$this->last_error='';$this->resultIds=[];$this->projectedLengths=[];$this->rows=0;
  if($mode!=='ARRAY_A'){throw new RuntimeException('bad result format');}
  try{$q=$this->pdo->prepare($sql);foreach($this->params as $i=>$v){$q->bindValue($i+1,$v,is_int($v)?PDO::PARAM_INT:PDO::PARAM_STR);}$q->execute();$rows=$q->fetchAll(PDO::FETCH_ASSOC);$q->closeCursor();$this->rows=count($rows);foreach($rows as $r){$this->resultIds[]=(int)$r['object_id'];if($r['meta_value']===null){$this->projectedLengths[]=(int)$r['meta_value_bytes'];}}if($this->afterQuery){($this->afterQuery)($this);}return $rows;}
  catch(Throwable $e){$this->last_error='synthetic statement refused';return [];}
 }
}
$db=new ActualQueryFixture($pdo);$initialId=(string)$pdo->query('SELECT CONNECTION_ID()')->fetchColumn();
$attest=static function($db)use($pdo,$uuid,$schema,$initialId,$files){$e=$pdo->query('SELECT @@server_uuid AS server_uuid,DATABASE() AS schema_name,CONNECTION_ID() AS cid,@@autocommit AS ac,@@transaction_read_only AS ro,@@session.max_execution_time AS deadline')->fetch(PDO::FETCH_ASSOC);return ['server'=>$e['server_uuid'],'schema'=>$e['schema_name'],'session'=>$e['cid'],'dedicated'=>$e['server_uuid']===$uuid&&$e['schema_name']===$schema&&(string)$e['cid']===$initialId,'read_only'=>$e['ro']==='1','autocommit'=>$e['ac']==='1','outside_transaction'=>!$pdo->inTransaction(),'no_reconnect'=>(string)$e['cid']===$initialId,'innodb_statement_snapshot'=>true,'query_filters_absent'=>true,'errors_suppressed'=>true,'bounded_query_io'=>(int)$e['deadline']===2000&&(int)ini_get('mysqlnd.net_read_timeout')===3,'immutable_uploads_snapshot'=>(fileperms($files)&0777)===0500,'uploads_root'=>$files,'environment'=>'isolated-fixture','posts'=>'fixture_posts','postmeta'=>'fixture_postmeta'];};
$reader=new Reader($db,$attest,static fn($name)=>strtolower($name),'isolated-fixture',$files);$snap=new Snapshot($reader,'isolated-fixture');$key='variant:fixture:A';
$good=$snap->read($key);check($good!==null&&$db->queries===2&&array_column($good['source']['gallery'],'attachment_id')===[1,2]&&$good['source']['direct_attachment_id']===null,'exact actual CTE and scoped coherent result');check(!in_array(999,$db->resultIds,true)&&!in_array(12,$db->resultIds,true)&&count(array_unique($db->resultIds))===4,'no unrelated rows');
check($snap->read($key)===$good&&$db->queries===4,'repeat coherent read');
$del=$admin->prepare('DELETE FROM fixture_postmeta WHERE meta_id=?');$upd=$admin->prepare('UPDATE fixture_postmeta SET meta_value=? WHERE meta_id=?');
$ins->execute([200,11,'_BK_VIORINA_KEY','variant:fixture:A']);check($snap->read($key)===null&&$reader->attachment(1)===[],'case alias duplicate held');$del->execute([200]);
$ins->execute([201,11,'_sku','SYNTHETIC-A']);check($snap->read($key)===null,'identical duplicate field held');$del->execute([201]);
$ins->execute([202,12,'_bk_viorina_key','variant:fixture:A']);check($snap->read($key)===null,'duplicate variation identity held');$del->execute([202]);
$ins->execute([203,11,'attribute_Color','blue']);check($snap->read($key)===null,'attribute alias held');$del->execute([203]);
$upd->execute([str_repeat('x',4097),1]);check($snap->read($key)===null&&in_array(4097,$db->projectedLengths,true),'actual SQL oversize projection holds');$upd->execute(['SYNTHETIC-A',1]);
$upd->execute([str_repeat('x',65537),20]);check($snap->read($key)===null&&in_array(65537,$db->projectedLengths,true),'actual parent projection holds');$upd->execute([serialize($attrs),20]);
for($j=0;$j<401;$j++){$ins->execute([2000+$j,11,'attribute_fixture_'.$j,'x']);}check($snap->read($key)===null&&$db->rows===401,'actual row-limit sentinel holds');$admin->exec('DELETE FROM fixture_postmeta WHERE meta_id BETWEEN 2000 AND 2400');
for($j=0;$j<70;$j++){$ins->execute([3000+$j,11,'attribute_fixture_'.$j,str_repeat('x',4096)]);}check($snap->read($key)===null,'actual aggregate metadata cap held');$admin->exec('DELETE FROM fixture_postmeta WHERE meta_id BETWEEN 3000 AND 3069');
$before=$db->queries;$db->afterQuery=static function($db)use($upd,$before){if($db->queries===$before+1){$upd->execute(['SYNTHETIC-DRIFT',1]);}};check($snap->read($key)===null&&$reader->attachment(1)===[],'actual committed drift between discovery/final held');$db->afterQuery=null;$upd->execute(['SYNTHETIC-A',1]);
$changed=$attrs;$changed['color']['value']='blue | red | green';$upd->execute([serialize($changed),20]);$fresh=$snap->read($key);check($fresh!==null&&$fresh['fingerprint']!==$good['fingerprint'],'actual parent metadata fingerprint drift');$upd->execute([serialize($attrs),20]);
check($snap->read($key)===$good,'exact baseline restored within synthetic fixture');
echo 'MYSQL_MEDIA_READER: '.json_encode(['version'=>$identity['version'],'checks'=>$checks,'query_count'=>$db->queries,'native_prepared'=>true,'read_only_grants'=>true,'network'=>'unix socket only','fixture'=>'synthetic','production'=>false],JSON_THROW_ON_ERROR).PHP_EOL;
