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
use BabyKangaroo\Modules\Homepage\DedicatedMediaPdoSession as Session;
function connectTest(string $socket,string $user,?string $schema=null):PDO{return new PDO('mysql:unix_socket='.$socket.($schema===null?'':';dbname='.$schema).';charset=utf8mb4',$user,'',[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_EMULATE_PREPARES=>false,PDO::ATTR_STRINGIFY_FETCHES=>true,PDO::ATTR_PERSISTENT=>false,PDO::ATTR_TIMEOUT=>3,PDO::MYSQL_ATTR_MULTI_STATEMENTS=>false]);}
function check(bool $ok,string $label):void{global $checks;++$checks;if(!$ok){throw new RuntimeException('fixture failed: '.$label);}}
$checks=0;$admin=connectTest($sock,'root');$identity=$admin->query('SELECT @@server_uuid AS uuid, VERSION() AS version')->fetch(PDO::FETCH_ASSOC);
if($identity['uuid']!==$uuid||!str_starts_with($identity['version'],'8.4.')){throw new RuntimeException('unexpected synthetic server');}
$admin->exec("CREATE DATABASE `$schema` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");$admin->exec("USE `$schema`");
$admin->exec("CREATE TABLE fixture_posts(ID BIGINT UNSIGNED PRIMARY KEY,post_parent BIGINT UNSIGNED NOT NULL,post_type VARCHAR(32),post_status VARCHAR(32),post_mime_type VARCHAR(100)) ENGINE=InnoDB");
$admin->exec("CREATE TABLE fixture_postmeta(meta_id BIGINT UNSIGNED PRIMARY KEY,post_id BIGINT UNSIGNED NOT NULL,meta_key VARCHAR(255),meta_value LONGTEXT,KEY(post_id)) ENGINE=InnoDB");
$admin->exec("CREATE USER 'fixture_reader'@'localhost' IDENTIFIED BY ''");$admin->exec("GRANT SELECT ON `$schema`.`fixture_posts` TO 'fixture_reader'@'localhost'");$admin->exec("GRANT SELECT ON `$schema`.`fixture_postmeta` TO 'fixture_reader'@'localhost'");
$files=$root.'/uploads';if(!mkdir($files,0700)){throw new RuntimeException('fixture uploads unavailable');}
register_shutdown_function(static function()use($files){chmod($files,0700);foreach(['1.webp','2.webp','999.webp'] as $n){$p=$files.'/'.$n;if(is_file($p)){chmod($p,0600);unlink($p);}}rmdir($files);});
foreach([1,2,999] as $i){file_put_contents($files.'/'.$i.'.webp','synthetic asset '.$i);chmod($files.'/'.$i.'.webp',0400);}chmod($files,0500);
$pi=$admin->prepare('INSERT INTO fixture_posts VALUES(?,?,?,?,?)');foreach([[11,10,'product_variation','publish',''],[10,0,'product','publish',''],[12,10,'product_variation','publish',''],[1,10,'attachment','inherit','image/webp'],[2,10,'attachment','inherit','image/webp'],[999,0,'attachment','inherit','image/webp']] as $r){$pi->execute($r);}
$ins=$admin->prepare('INSERT INTO fixture_postmeta VALUES(?,?,?,?)');$map=['_sku'=>'SYNTHETIC-A','_bk_viorina_key'=>'variant:fixture:A','_bk_viorina_variant'=>'A','_bk_viorina_record'=>'1','_bk_viorina_source_sha256'=>str_repeat('a',64),'_bk_viorina_gallery_ids'=>serialize([1,2]),'attribute_color'=>'blue'];$i=0;foreach($map as $k=>$v){$ins->execute([++$i,11,$k,$v]);}
$attrs=['color'=>['name'=>'Color','value'=>'blue | red','position'=>0,'is_visible'=>1,'is_variation'=>1,'is_taxonomy'=>0]];$ins->execute([20,10,'_product_attributes',serialize($attrs)]);
foreach([1,2,999] as $i){$ins->execute([30+$i, $i,'_wp_attached_file',$i.'.webp']);$ins->execute([50+$i, $i,'_bk_viorina_image_hash',hash_file('sha256',$files.'/'.$i.'.webp')]);}
$ins->execute([100,12,'_bk_viorina_key','variant:fixture:B']);
// These global defaults apply ONLY to the uniquely isolated disposable fixture server.
// The existing synthetic admin session remains read-write; the native source issues no SET.
$admin->exec('SET GLOBAL transaction_read_only=ON');$admin->exec('SET GLOBAL max_execution_time=2000');
$probe=connectTest($sock,'fixture_reader',$schema);
$actual=$probe->query('SELECT @@server_uuid AS uuid,DATABASE() AS schema_name,CONNECTION_ID() AS cid,VERSION() AS version,CURRENT_USER() AS account,CURRENT_ROLE() AS role,@@autocommit AS ac,@@transaction_read_only AS ro,@@global.read_only AS server_ro,@@global.super_read_only AS server_sro,@@session.max_execution_time AS deadline')->fetch(PDO::FETCH_ASSOC);
$g=$probe->query('SHOW GRANTS FOR CURRENT_USER')->fetchAll(PDO::FETCH_COLUMN);$expected=['GRANT USAGE ON *.* TO `fixture_reader`@`localhost`','GRANT SELECT ON `'.$schema.'`.`fixture_posts` TO `fixture_reader`@`localhost`','GRANT SELECT ON `'.$schema.'`.`fixture_postmeta` TO `fixture_reader`@`localhost`'];sort($g,SORT_STRING);sort($expected,SORT_STRING);
$attrs=['driver'=>$probe->getAttribute(PDO::ATTR_DRIVER_NAME),'persistent'=>$probe->getAttribute(PDO::ATTR_PERSISTENT),'emulate'=>$probe->getAttribute(PDO::ATTR_EMULATE_PREPARES),'errmode'=>$probe->getAttribute(PDO::ATTR_ERRMODE),'mysqlnd'=>str_starts_with((string)$probe->getAttribute(PDO::ATTR_CLIENT_VERSION),'mysqlnd'),'unix'=>str_contains((string)$probe->getAttribute(PDO::ATTR_CONNECTION_STATUS),'UNIX socket')];
$state=['uuid_exact'=>$actual['uuid']===$uuid,'schema_exact'=>$actual['schema_name']===$schema,'account_exact'=>$actual['account']==='fixture_reader@localhost','role'=>$actual['role'],'autocommit'=>$actual['ac'],'transaction_read_only'=>$actual['ro'],'global_read_only'=>$actual['server_ro'],'global_super_read_only'=>$actual['server_sro'],'statement_timeout'=>$actual['deadline'],'outside_transaction'=>!$probe->inTransaction(),'grants_exact'=>$g===$expected,'grant_rows'=>count($g),'mysqlnd_read_timeout'=>ini_get('mysqlnd.net_read_timeout')];
echo 'NATIVE_PROBE: '.json_encode(['attributes'=>$attrs,'state'=>$state],JSON_THROW_ON_ERROR).PHP_EOL;$probe=null;
check($g===$expected,'actual exact table-level SELECT grants');check($actual['ro']==='1'&&$actual['ac']==='1'&&$actual['deadline']==='2000','actual preconfigured readonly and timeout');
$config=['prefix'=>'fixture_','schema'=>$schema,'user'=>'fixture_reader','server_uuid'=>$uuid,'environment'=>'synthetic-fixture','socket'=>$sock,'uploads_root'=>$files];
// Synthetic trusted proof input exercises the gated native class. No genuine production
// protected-filesystem or blocked-driver-timeout receipt is claimed by this fixture.
$proof=['environment'=>$config['environment'],'socket'=>$sock,'uploads_root'=>$files,'server_uuid'=>$uuid,'schema'=>$schema,'user'=>'fixture_reader','prefix'=>'fixture_','driver_read_timeout_seconds'=>3,'driver_read_timeout_verified'=>true,'immutable_uploads_snapshot'=>true,'protected_socket'=>true,'receipt_sha256'=>hash('sha256','synthetic-fixture-only:'.$uuid)];
function openSession(array $config,array $proof,?Closure $callback=null):Session{ $s=new Session($config,$callback??static fn($c)=>$proof);$s->open('');return $s; }
function refuse(Closure $f,string $label):void{try{$f();throw new LogicException('unexpected operation');}catch(RuntimeException $e){check($e->getMessage()==='Media readonly session refused'&&$e->getPrevious()===null,$label);}}
function discSql(Session $s):string{return (new ReflectionMethod(Session::class,'expectedSql'))->invoke($s,false,0);}
function finalSql(Session $s,int $n):string{return (new ReflectionMethod(Session::class,'expectedSql'))->invoke($s,true,$n);}
function discover(Session $s):array{return $s->get_results($s->prepare(discSql($s),'variant:fixture:A'),'ARRAY_A');}
function stateDigest(PDO $db):string{return hash('sha256',json_encode([$db->query('SELECT * FROM fixture_posts ORDER BY ID')->fetchAll(PDO::FETCH_ASSOC),$db->query('SELECT * FROM fixture_postmeta ORDER BY meta_id')->fetchAll(PDO::FETCH_ASSOC)],JSON_THROW_ON_ERROR));}
$baseline=stateDigest($admin);$s=openSession($config,$proof);$att=$s->attest();check($att['read_only']&&$att['server']===$uuid&&$att['schema']===$schema&&$att['session']!=='','actual native class attestation');
$r=new Reader($s,static fn($db)=>$db->attest(),static fn($name)=>strtolower($name),'synthetic-fixture',$files);$snap=new Snapshot($r,'synthetic-fixture');$good=$snap->read('variant:fixture:A');check($good!==null&&array_column($good['source']['gallery'],'attachment_id')===[1,2]&&$good['source']['direct_attachment_id']===null,'actual repository reader through native session');check($snap->read('variant:fixture:A')===$good,'actual repeat snapshot');$s->close();
$s=openSession($config,$proof);refuse(fn()=>$s->prepare(finalSql($s,2),'variant:fixture:A',1,2),'no direct final without discovery');
foreach([['variant:fixture:B',1,2],['variant:fixture:A',1,2,999],['variant:fixture:A',1]] as $bad){$s=openSession($config,$proof);check(discover($s)!==[],'actual discovery positive');refuse(fn()=>$s->prepare(finalSql($s,count($bad)-1),...$bad),'actual wrong scope rejected before final');}
$s=openSession($config,$proof);$old=$s->prepare(discSql($s),'variant:fixture:A');check($s->get_results($old,'ARRAY_A')!==[],'actual first opaque discovery');$new=$s->prepare(discSql($s),'variant:fixture:A');check($old!==$new,'opaque unique handle');check($s->get_results($old,'ARRAY_A')===[]&&$s->get_results($new,'ARRAY_A')===[],'stale handle cannot consume actual pending read');
$s=openSession($config,$proof);discover($s);$q=$s->prepare(finalSql($s,2),'variant:fixture:A',1,2);$rows=$s->get_results($q,'ARRAY_A');check($rows!==[]&&!in_array(999,array_map(static fn($r)=>(int)$r['object_id'],$rows),true),'actual exact final excludes unrelated attachment');check($s->get_results($q,'ARRAY_A')===[],'final replay refused');
$upd=$admin->prepare('UPDATE fixture_postmeta SET meta_value=? WHERE meta_id=?');$s=openSession($config,$proof);discover($s);$upd->execute(['SYNTHETIC-DRIFT',1]);$q=$s->prepare(finalSql($s,2),'variant:fixture:A',1,2);check($s->get_results($q,'ARRAY_A')===[]&&$s->last_error==='Media readonly session refused','actual committed source drift held before rows released');$upd->execute(['SYNTHETIC-A',1]);
$s=openSession($config,$proof);discover($s);$upd->execute(['variant:fixture:DELETED',2]);$q=$s->prepare(finalSql($s,2),'variant:fixture:A',1,2);check($s->get_results($q,'ARRAY_A')===[]&&$s->last_error==='Media readonly session refused','actual missing variation final held');$upd->execute(['variant:fixture:A',2]);
$s=openSession($config,$proof);refuse(fn()=>$s->prepare("UPDATE fixture_posts SET post_status='draft'",'variant:fixture:A'),'prohibited write rejected by source before statement');
// Re-entry via trusted fixture proof callback, exercising real native connection but synthetic capability receipt.
$reenter=false;$s=null;$callback=static function($c)use(&$s,&$reenter,$proof){if($reenter){try{$s->attest();}catch(RuntimeException $e){}}return $proof;};$s=openSession($config,$proof,$callback);$q=$s->prepare(discSql($s),'variant:fixture:A');$reenter=true;check($s->get_results($q,'ARRAY_A')===[]&&$s->last_error==='Media readonly session refused','reentrant actual pending read refused');
check(stateDigest($admin)===$baseline,'synthetic rows exactly restored; no reader writes');
echo 'MYSQL_NATIVE_MEDIA_PDO: '.json_encode(['version'=>$identity['version'],'checks'=>$checks,'native_class'=>true,'network'=>'unix socket only','fixture'=>'synthetic','production'=>false,'actual_blocked_timeout_proved'=>false,'production_storage_attestation_proved'=>false],JSON_THROW_ON_ERROR).PHP_EOL;
