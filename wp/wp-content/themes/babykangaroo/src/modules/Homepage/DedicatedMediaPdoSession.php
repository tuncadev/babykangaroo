<?php
declare(strict_types=1);
namespace BabyKangaroo\Modules\Homepage;

/** Disconnected-by-default, dedicated WPDB-shaped read source. Never use shared WPDB.
 * A trusted boundary provider must prove protected local socket/uploads and actual bounded
 * driver I/O for this exact environment before connection. This class does not create that
 * evidence, read WP configuration, provision grants, change session variables, or wire runtime.
 */
final class DedicatedMediaPdoSession
{
    public readonly string $posts;
    public readonly string $postmeta;
    public string $last_error='';
    private ?\PDO $pdo=null;
    private ?array $identity=null;
    private ?array $proof=null;
    private ?array $pending=null;
    private ?array $discovery=null;
    private bool $failed=false;
    private bool $busy=false;
    private const IDENTITY_SQL='SELECT @@server_uuid AS server_uuid,DATABASE() AS schema_name,CONNECTION_ID() AS cid,VERSION() AS version,CURRENT_USER() AS account,CURRENT_ROLE() AS active_role,@@autocommit AS ac,@@transaction_read_only AS ro,@@global.read_only AS server_ro,@@global.super_read_only AS server_sro,@@session.max_execution_time AS deadline';
    private const GRANTS_SQL='SHOW GRANTS FOR CURRENT_USER';

    /** Config is injected explicitly; it contains no password or WordPress configuration. */
    public function __construct(private readonly array $config, private readonly ?\Closure $boundaryEvidence=null, private readonly ?\Closure $fixtureFactory=null)
    {
        $prefix=$config['prefix']??null;
        if (!is_string($prefix)||!preg_match('/^[a-zA-Z0-9_]{1,48}$/D',$prefix)) { throw new \InvalidArgumentException('Invalid media session configuration'); }
        $this->posts=$prefix.'posts';$this->postmeta=$prefix.'postmeta';
    }

    /** Explicit opt-in only. Preconfigured server-side readonly and timeout are required. No SET or reconnect. */
    public function open(#[\SensitiveParameter] string $password): void
    {
        $this->enter();
        try {
            if ($this->pdo!==null) { $this->block(); }
            $c=$this->config;
            if (!is_string($c['schema']??null)||!preg_match('/^[a-zA-Z0-9_]{1,64}$/D',$c['schema'])
                ||!is_string($c['user']??null)||!preg_match('/^[a-zA-Z0-9_]{1,32}$/D',$c['user'])
                ||!is_string($c['server_uuid']??null)||!preg_match('/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/D',$c['server_uuid'])
                ||!is_string($c['environment']??null)||$c['environment']===''||!is_string($c['uploads_root']??null)
                ||!str_starts_with($c['uploads_root'],'/')||realpath($c['uploads_root'])!==$c['uploads_root']||!is_dir($c['uploads_root'])
                ||!is_string($c['socket']??null)||!str_starts_with($c['socket'],'/')||strpbrk($c['socket'],";\0\r\n")!==false
                ||realpath($c['socket'])!==$c['socket']||is_link($c['socket'])||@filetype($c['socket'])!=='socket') { $this->block(); }
            if ($this->fixtureFactory!==null&&$c['environment']!=='synthetic-fixture') { $this->block(); }
            $this->proof=$this->readProof();
            $options=[\PDO::ATTR_ERRMODE=>\PDO::ERRMODE_EXCEPTION,\PDO::ATTR_EMULATE_PREPARES=>false,\PDO::ATTR_PERSISTENT=>false,
                \PDO::ATTR_STRINGIFY_FETCHES=>true,\PDO::ATTR_TIMEOUT=>3,\PDO::MYSQL_ATTR_MULTI_STATEMENTS=>false];
            $dsn='mysql:unix_socket='.$c['socket'].';dbname='.$c['schema'].';charset=utf8mb4';
            // Fixture factory is test-only; production must use this native constructor.
            $pdo=$this->fixtureFactory!==null?($this->fixtureFactory)($dsn,$c['user'],$password,$options):new \PDO($dsn,$c['user'],$password,$options);
            if ($this->failed) { $this->block(); }$this->pdo=$pdo;
            if ($this->pdo->getAttribute(\PDO::ATTR_DRIVER_NAME)!=='mysql'||$this->pdo->getAttribute(\PDO::ATTR_PERSISTENT)!==false
                ||$this->pdo->getAttribute(\PDO::ATTR_EMULATE_PREPARES)!==false||$this->pdo->getAttribute(\PDO::ATTR_ERRMODE)!==\PDO::ERRMODE_EXCEPTION
                ||!str_starts_with((string)$this->pdo->getAttribute(\PDO::ATTR_CLIENT_VERSION),'mysqlnd')
                ||!str_contains((string)$this->pdo->getAttribute(\PDO::ATTR_CONNECTION_STATUS),'UNIX socket')) { $this->block(); }
            $this->identity=$this->inspectIdentity();
        } catch (\Throwable $e) { $this->block(); } finally { $this->busy=false; }
    }

    /** Reader invokes this before/after exact SELECTs; independent proof must remain current. */
    public function attest(): array
    {
        $this->enter();
        try { return $this->attestInternal(); } catch (\Throwable $e) { $this->block(); } finally { $this->busy=false; }
    }
    private function attestInternal(): array
    {
        try {
            if ($this->failed||$this->pdo===null||$this->identity===null||$this->readProof()!==$this->proof||$this->inspectIdentity()!==$this->identity) { $this->block(); }
            $c=$this->config;
            return ['server'=>$this->identity['server_uuid'],'schema'=>$c['schema'],'session'=>$this->identity['cid'],
                'dedicated'=>true,'read_only'=>true,'autocommit'=>true,'outside_transaction'=>true,'no_reconnect'=>true,
                'innodb_statement_snapshot'=>true,'query_filters_absent'=>true,'errors_suppressed'=>true,'bounded_query_io'=>true,
                'immutable_uploads_snapshot'=>true,'uploads_root'=>$c['uploads_root'],'environment'=>$c['environment'],'posts'=>$this->posts,'postmeta'=>$this->postmeta];
        } catch (\Throwable $e) { $this->block(); }
    }

    /** Allow ONLY the two exact reader CTE shapes, with native typed bindings. */
    public function prepare(string $sql,mixed ...$args): string
    {
        $this->enter();
        try {
            $this->attestInternal();
            if ($this->pending!==null||!is_string($args[0]??null)||!str_starts_with($args[0],'variant:')||strlen($args[0])>255) { $this->block(); }
            $ids=array_slice($args,1);$sorted=$ids;sort($sorted,SORT_NUMERIC);
            if (count($ids)>129||$ids!==$sorted||count(array_unique($ids,SORT_REGULAR))!==count($ids)) { $this->block(); }
            foreach ($ids as $id) { if (!is_int($id)||$id<=0) { $this->block(); } }
            $isDiscovery=$ids===[]&&$sql===$this->expectedSql(false,0);$receipt=null;
            if ($isDiscovery) {
                // A new discovery invalidates any earlier, unused final-query scope.
                $this->discovery=null;
            } else {
                if ($sql!==$this->expectedSql(true,count($ids))||$this->discovery===null||$this->discovery['key']!==$args[0]||$this->discovery['ids']!==$ids||$this->discovery['session']!==$this->identity['cid']) { $this->block(); }
                $receipt=$this->discovery;
                // Consume before preparing; even an unsuccessful final query cannot replay.
                $this->discovery=null;
            }
            // Literal template equality above prevents arbitrary SQL or interpolation.
            $native=str_replace(['%s','%d'],'?',$sql);
            if (substr_count($native,'?')!==count($args)) { $this->block(); }
            // Never return the query shape as a reusable capability.
            $handle=bin2hex(random_bytes(32));
            $this->pending=['handle'=>$handle,'sql'=>$native,'args'=>$args,'discovery'=>$isDiscovery,'receipt'=>$receipt];
            return $handle;
        } catch (\Throwable $e) { $this->block(); } finally { $this->busy=false; }
    }
    public function get_results(string $handle,string $format): array
    {
        $entered=false;
        try {
            $this->enter();$entered=true;
            if ($format!=='ARRAY_A'||$this->pending===null||!hash_equals($this->pending['handle'],$handle)) { $this->block(); }
            $pending=$this->pending;$this->pending=null;
            $this->attestInternal();
            $q=$this->pdo->prepare($pending['sql']);if ($q===false) { $this->block(); }
            foreach ($pending['args'] as $i=>$v) { if (!$q->bindValue($i+1,$v,is_int($v)?\PDO::PARAM_INT:\PDO::PARAM_STR)) { $this->block(); } }
            if (!$q->execute()) { $this->block(); }
            $rows=$q->fetchAll(\PDO::FETCH_ASSOC);$q->closeCursor();
            if (!is_array($rows)||!array_is_list($rows)||count($rows)>400) { $this->block(); }
            $this->attestInternal();
            if ($pending['discovery']) {
                // Do not authorize any attachment-only query if discovery had no variant.
                $receipt=$this->discoveryReceipt($rows,$pending['args'][0]);
                $this->discovery=$receipt===null?null:$receipt+['key'=>$pending['args'][0],'session'=>$this->identity['cid']];
            } else {
                $this->validateFinal($rows,$pending['receipt']);
            }
            $this->last_error='';return $rows;
        } catch (\Throwable $e) { $this->failed=true;$this->pending=null;$this->discovery=null;$this->pdo=null;$this->last_error='Media readonly session refused';return []; } finally { if ($entered) { $this->busy=false; } }
    }

    /** Scope receipt from exact same-session actual discovery rows only; full source verification remains in reader. */
    private function discoveryReceipt(array $rows,string $key): ?array
    {
        if ($rows===[]) { return null; }
        if (count($rows)>400) { $this->block(); }
        $identity=null;$meta=[];$seen=[];$rawProof=[];$budget=256*1024;
        $allowed=['_sku','_bk_viorina_key','_bk_viorina_variant','_bk_viorina_record','_bk_viorina_source_sha256','_bk_viorina_gallery_ids','_thumbnail_id'];
        foreach ($rows as $r) {
            $id=self::positiveId($r['object_id']??null);$parent=self::positiveId($r['post_parent']??null);$mid=self::positiveId($r['meta_id']??null);
            $k=$r['meta_key']??null;$v=$r['meta_value']??null;$len=$r['meta_value_bytes']??null;
            if (!$id||!$parent||$id===$parent||!$mid||!is_string($k)||!is_string($v)||!is_string($len)||$len!==(string)strlen($v)
                ||strlen($v)>($k==='_bk_viorina_gallery_ids'?16384:4096)||isset($meta[$k])||isset($seen[$mid])
                ||(!in_array($k,$allowed,true)&&!preg_match('/^attribute_(?:[a-z0-9_-]|%[0-9a-f]{2})+$/D',$k))
                ||($r['role']??null)!=='variation'||($r['post_type']??null)!=='product_variation'||($r['post_status']??null)!=='publish') { $this->block(); }
            if (strlen($k)+strlen($v)>$budget) { $this->block(); }$budget-=strlen($k)+strlen($v);
            if ($identity!==null&&$identity!==[$id,$parent]) { $this->block(); }$identity=[$id,$parent];
            $meta[$k]=$v;$seen[$mid]=true;
            $rawProof[$k]=['meta_id'=>$mid,'bytes'=>$len,'sha256'=>hash('sha256',$v),'mime'=>$r['post_mime_type']??null];
        }
        foreach (array_diff($allowed,['_thumbnail_id']) as $k) { if (!isset($meta[$k])) { $this->block(); } }
        if ($meta['_bk_viorina_key']!==$key||$meta['_bk_viorina_variant']===''||!str_ends_with($key,':'.$meta['_bk_viorina_variant'])
            ||$meta['_sku']===''||!self::positiveId($meta['_bk_viorina_record'])||!preg_match('/^[a-f0-9]{64}$/D',$meta['_bk_viorina_source_sha256'])) { $this->block(); }
        // Strict canonical integer-list, matching the reader's discovery parser. No unserialize.
        $raw=$meta['_bk_viorina_gallery_ids'];
        if (!preg_match('/^a:(0|[1-9][0-9]*):\{(.*)\}$/sD',$raw,$m)) { $this->block(); }
        $n=$m[1]==='0'?0:self::positiveId($m[1]);if ($n===null||$n>128) { $this->block(); }
        $ids=[];$offset=0;
        for ($i=0;$i<$n;$i++) {
            if (!preg_match('/\Gi:(0|[1-9][0-9]*);i:([1-9][0-9]*);/',$m[2],$a,0,$offset)||$a[1]!==(string)$i||!($id=self::positiveId($a[2]))||in_array($id,$ids,true)) { $this->block(); }
            $ids[]=$id;$offset+=strlen($a[0]);
        }
        if ($offset!==strlen($m[2])) { $this->block(); }
        if (array_key_exists('_thumbnail_id',$meta)) { $id=self::positiveId($meta['_thumbnail_id']);if (!$id) { $this->block(); }if (!in_array($id,$ids,true)) { $ids[]=$id; } }
        sort($ids,SORT_NUMERIC);ksort($rawProof,SORT_STRING);
        return ['ids'=>$ids,'variant_id'=>$identity[0],'parent_id'=>$identity[1],'fingerprint'=>hash('sha256',json_encode(['identity'=>$identity,'meta'=>$rawProof],JSON_THROW_ON_ERROR|JSON_UNESCAPED_SLASHES))];
    }
    /** Before returning any final rows, independently bind the raw variant to discovery.
     * Even a shape-valid SELECT must not leak attachment rows after source deletion/drift.
     */
    private function validateFinal(array $rows,?array $receipt): void
    {
        if ($receipt===null||$receipt['session']!==$this->identity['cid']) { $this->block(); }
        $variant=[];$parent=false;$assets=[];
        foreach ($rows as $r) {
            $id=self::positiveId($r['object_id']??null);
            if (($r['role']??null)==='variation') { $variant[]=$r; }
            elseif (($r['role']??null)==='parent'&&$id===$receipt['parent_id']&&($r['post_type']??null)==='product'&&($r['post_status']??null)==='publish') { $parent=true; }
            elseif (($r['role']??null)==='attachment'&&$id!==null&&in_array($id,$receipt['ids'],true)&&($r['post_type']??null)==='attachment') { $assets[$id]=true; }
            else { $this->block(); }
        }
        $actual=$this->discoveryReceipt($variant,$receipt['key']);$ids=array_keys($assets);sort($ids,SORT_NUMERIC);
        if (!$parent||$ids!==$receipt['ids']||$actual===null||$actual!==array_intersect_key($receipt,array_flip(['ids','variant_id','parent_id','fingerprint']))) { $this->block(); }
    }
    private static function positiveId(mixed $value): ?int
    { if (!is_string($value)) { return null; }$id=(int)$value;return $id>0&&(string)$id===$value?$id:null; }

    /** Close permanently; a fresh explicit session is a new object, never reconnect this run. */
    public function close(): void
    { if ($this->busy) { $this->block(); }$this->failed=true;$this->pending=null;$this->discovery=null;$this->pdo=null;$this->identity=null;$this->proof=null;$this->last_error='Media readonly session refused'; }

    /** Only internally fixed SELECT/SHOW statements; no arbitrary query method. */
    private function inspectIdentity(): array
    {
        if ($this->pdo===null||$this->pdo->inTransaction()) { $this->block(); }
        $r=$this->pdo->query(self::IDENTITY_SQL);if ($r===false) { $this->block(); }
        $rows=$r->fetchAll(\PDO::FETCH_ASSOC);$r->closeCursor();if (count($rows)!==1) { $this->block(); }$e=$rows[0];$c=$this->config;
        if (($e['server_uuid']??null)!==$c['server_uuid']||($e['schema_name']??null)!==$c['schema']||($e['account']??null)!==$c['user'].'@localhost'
            ||($e['active_role']??null)!=='NONE'||!is_string($e['cid']??null)||!preg_match('/^[1-9][0-9]*$/D',$e['cid'])
            ||!str_starts_with((string)($e['version']??''),'8.4.')||($e['ac']??null)!=='1'||($e['ro']??null)!=='1'||($e['server_ro']??null)!=='0'||($e['server_sro']??null)!=='0'
            ||!is_string($e['deadline']??null)||!preg_match('/^[1-9][0-9]*$/D',$e['deadline'])||(int)$e['deadline']>2000||$this->pdo->inTransaction()) { $this->block(); }
        $g=$this->pdo->query(self::GRANTS_SQL);if ($g===false) { $this->block(); }$grants=$g->fetchAll(\PDO::FETCH_COLUMN);$g->closeCursor();
        // Strict supported grant format; reject roles, schema/global grants, grant option and extras.
        $account='`'.$c['user'].'`@`localhost`';$schema='`'.$c['schema'].'`';$expected=['GRANT USAGE ON *.* TO '.$account,'GRANT SELECT ON '.$schema.'.`'.$this->posts.'` TO '.$account,'GRANT SELECT ON '.$schema.'.`'.$this->postmeta.'` TO '.$account];
        sort($grants,SORT_STRING);sort($expected,SORT_STRING);if ($grants!==$expected) { $this->block(); }
        $q=$this->pdo->prepare('SELECT TABLE_NAME,ENGINE FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN (?,?) ORDER BY TABLE_NAME');
        if ($q===false||!$q->bindValue(1,$this->posts,\PDO::PARAM_STR)||!$q->bindValue(2,$this->postmeta,\PDO::PARAM_STR)||!$q->execute()) { $this->block(); }$tables=$q->fetchAll(\PDO::FETCH_ASSOC);$q->closeCursor();
        $expectedTables=[['TABLE_NAME'=>$this->postmeta,'ENGINE'=>'InnoDB'],['TABLE_NAME'=>$this->posts,'ENGINE'=>'InnoDB']];
        if ($tables!==$expectedTables||$this->pdo->inTransaction()) { $this->block(); }
        ksort($e,SORT_STRING);return $e;
    }
    private function readProof(): array
    {
        if ($this->boundaryEvidence===null||(int)ini_get('mysqlnd.net_read_timeout')!==3) { $this->block(); }
        $p=($this->boundaryEvidence)($this->config);$c=$this->config;if ($this->failed) { $this->block(); }
        if (!is_array($p)||($p['environment']??null)!==$c['environment']||($p['socket']??null)!==$c['socket']||($p['uploads_root']??null)!==$c['uploads_root']
            ||($p['server_uuid']??null)!==$c['server_uuid']||($p['schema']??null)!==$c['schema']||($p['user']??null)!==$c['user']||($p['prefix']??null)!==$c['prefix']
            ||($p['driver_read_timeout_seconds']??null)!==3
            ||($p['driver_read_timeout_verified']??null)!==true||($p['immutable_uploads_snapshot']??null)!==true||($p['protected_socket']??null)!==true
            ||!is_string($p['receipt_sha256']??null)||!preg_match('/^[a-f0-9]{64}$/D',$p['receipt_sha256'])) { $this->block(); }
        ksort($p,SORT_STRING);return $p;
    }
    private function enter(): void
    { if ($this->busy||$this->failed) { $this->block(); }$this->busy=true; }
    private function block(): never
    {
        $this->failed=true;$this->pending=null;$this->discovery=null;$this->pdo=null;$this->last_error='Media readonly session refused';
        throw new \RuntimeException('Media readonly session refused');
    }
    private function expectedSql(bool $final,int $count): string
    {
        // Exact reviewed reader strings. Drift refuses rather than broadening the query grammar.
        $posts='`'.$this->posts.'`';$meta='`'.$this->postmeta.'`';
        $matched="SELECT p.ID AS variation_id,p.post_parent AS parent_id FROM $posts p JOIN $meta k ON k.post_id=p.ID AND LOWER(k.meta_key)='_bk_viorina_key' AND BINARY k.meta_value=BINARY %s WHERE p.post_type='product_variation'";
        $vfilter="(LOWER(m.meta_key) IN ('_sku','_bk_viorina_key','_bk_viorina_variant','_bk_viorina_record','_bk_viorina_source_sha256','_bk_viorina_gallery_ids','_thumbnail_id') OR LEFT(LOWER(m.meta_key),10)='attribute_')";
        $limit="CASE WHEN LOWER(m.meta_key)='_product_attributes' THEN 65536 WHEN LOWER(m.meta_key)='_bk_viorina_gallery_ids' THEN 16384 ELSE 4096 END";
        $fields="o.role,p.ID AS object_id,p.post_parent,p.post_type,p.post_status,p.post_mime_type,m.meta_id,m.meta_key,OCTET_LENGTH(m.meta_value) AS meta_value_bytes,CASE WHEN OCTET_LENGTH(m.meta_value)<=($limit) THEN m.meta_value ELSE NULL END AS meta_value";
        if (!$final) { return "WITH matches AS ($matched), objects AS (SELECT 'variation' AS role,variation_id AS object_id FROM matches) SELECT $fields FROM objects o JOIN $posts p ON p.ID=o.object_id LEFT JOIN $meta m ON m.post_id=p.ID AND $vfilter ORDER BY o.role,p.ID,m.meta_id LIMIT 401"; }
        $union=$count?" UNION ALL SELECT 'attachment',ID FROM $posts WHERE ID IN (".implode(',',array_fill(0,$count,'%d')).")":'';
        $objects="SELECT 'variation' AS role,variation_id AS object_id FROM matches UNION ALL SELECT 'parent',parent_id FROM matches".$union;
        return "WITH matches AS ($matched), objects AS ($objects) SELECT $fields FROM objects o JOIN $posts p ON p.ID=o.object_id LEFT JOIN $meta m ON m.post_id=p.ID AND ((o.role='variation' AND $vfilter) OR (o.role='parent' AND LOWER(m.meta_key)='_product_attributes') OR (o.role='attachment' AND LOWER(m.meta_key) IN ('_wp_attached_file','_bk_viorina_image_hash'))) ORDER BY o.role,p.ID,m.meta_id LIMIT 401";
    }
}
