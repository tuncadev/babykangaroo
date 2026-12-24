<?php
declare(strict_types=1);
namespace BabyKangaroo\Modules\Homepage;

/** Read-only WordPress-schema adapter; never instantiate from shared global $wpdb.
 * The injected dedicated wpdb-compatible session must independently attest actual server,
 * schema and connection identity, fresh autocommit/read-only statement snapshots, InnoDB
 * tables, no active transaction/reconnect or query filters, suppressed raw errors and independently
 * bounded query/I/O blocking. Uploads must be a protected immutable local snapshot for
 * the entire read; realpath/lstat/fopen alone do not make no-follow or path races atomic. No session creation,
 * authentication, transaction changes, runtime registration or DB writes are implemented.
 */
final class WordPressVariantMediaMetadataSource implements VariantMediaMetadataSource
{
    private const VARIATION_KEYS=['_sku','_bk_viorina_key','_bk_viorina_variant','_bk_viorina_record','_bk_viorina_source_sha256','_bk_viorina_gallery_ids','_thumbnail_id'];
    private const VKEYS="('_sku','_bk_viorina_key','_bk_viorina_variant','_bk_viorina_record','_bk_viorina_source_sha256','_bk_viorina_gallery_ids','_thumbnail_id')";
    private const MAX_TOTAL_ASSET_BYTES=32*1024*1024;
    private const MAX_TOTAL_META_BYTES=256*1024;
    private const MAX_ELAPSED_NS=5_000_000_000;
    private const MAX_ROWS=400;
    private array $assets=[];
    private int $remainingBytes=0;
    private int $remainingMetadata=0;
    private int $deadline=0;
    private int $lastClock=0;
    public function __construct(private readonly object $db, private readonly \Closure $attest, private readonly \Closure $canonicalAttribute,
        private readonly string $environment, private readonly string $uploadsRoot, private readonly ?\Closure $monotonicClock=null) {}

    public function variation(string $key): array
    {
        $this->assets=[];
        try {
            $this->lastClock=$this->now();
            $this->deadline=$this->lastClock+self::MAX_ELAPSED_NS;
            $this->remainingBytes=self::MAX_TOTAL_ASSET_BYTES;
            $this->remainingMetadata=self::MAX_TOTAL_META_BYTES;
            if ($this->environment==='' || !str_starts_with($key,'variant:') || strlen($key)>255) { return []; }
            $posts=$this->identifier($this->db->posts);$meta=$this->identifier($this->db->postmeta);
            $session=$this->evidence($posts,$meta);
            // First read discovers ONLY the candidate variation and its raw gallery identifiers.
            // Case-insensitive key selection intentionally includes wrong-case alias rows, which
            // exact validation below rejects. A duplicate identity can never pick the first row.
            $matched="SELECT p.ID AS variation_id,p.post_parent AS parent_id FROM $posts p JOIN $meta k ON k.post_id=p.ID AND LOWER(k.meta_key)='_bk_viorina_key' AND BINARY k.meta_value=BINARY %s WHERE p.post_type='product_variation'";
            $vfilter="(LOWER(m.meta_key) IN ".self::VKEYS." OR LEFT(LOWER(m.meta_key),10)='attribute_')";
            // Bound returned raw values at SQL projection too, before PHP buffers them.
            $limit="CASE WHEN LOWER(m.meta_key)='_product_attributes' THEN 65536 WHEN LOWER(m.meta_key)='_bk_viorina_gallery_ids' THEN 16384 ELSE 4096 END";
            $fields="o.role,p.ID AS object_id,p.post_parent,p.post_type,p.post_status,p.post_mime_type,m.meta_id,m.meta_key,OCTET_LENGTH(m.meta_value) AS meta_value_bytes,CASE WHEN OCTET_LENGTH(m.meta_value)<=($limit) THEN m.meta_value ELSE NULL END AS meta_value";
            $first="WITH matches AS ($matched), objects AS (SELECT 'variation' AS role,variation_id AS object_id FROM matches) SELECT $fields FROM objects o JOIN $posts p ON p.ID=o.object_id LEFT JOIN $meta m ON m.post_id=p.ID AND $vfilter ORDER BY o.role,p.ID,m.meta_id LIMIT 401";
            $v=$this->variant($this->query($first,[$key],$session,$posts,$meta),$key);
            // One final coherent read statement contains matching variation, exact parent and
            // only the discovered attachment IDs. No SQL transaction or shared session mutation.
            $ids=$this->assetIds($v['meta_rows']);
            $union=$ids?" UNION ALL SELECT 'attachment',ID FROM $posts WHERE ID IN (".implode(',',array_fill(0,count($ids),'%d')).")":'';
            $objects="SELECT 'variation' AS role,variation_id AS object_id FROM matches UNION ALL SELECT 'parent',parent_id FROM matches".$union;
            $final="WITH matches AS ($matched), objects AS ($objects) SELECT $fields FROM objects o JOIN $posts p ON p.ID=o.object_id LEFT JOIN $meta m ON m.post_id=p.ID AND ((o.role='variation' AND $vfilter) OR (o.role='parent' AND LOWER(m.meta_key)='_product_attributes') OR (o.role='attachment' AND LOWER(m.meta_key) IN ('_wp_attached_file','_bk_viorina_image_hash'))) ORDER BY o.role,p.ID,m.meta_id LIMIT 401";
            $rows=$this->query($final,[$key,...$ids],$session,$posts,$meta);
            $parts=['variation'=>[],'parent'=>[],'attachment'=>[]];
            foreach ($rows as $r) { if (!isset($parts[$r['role']??''])) { return []; } $parts[$r['role']][]=$r; }
            if ($this->variant($parts['variation'],$key)!==$v || !$this->parentAttributes($parts['parent'],$v)) { return []; }
            $by=[];
            foreach ($parts['attachment'] as $r) { $id=self::id($r['object_id']??null);if (!$id || !in_array($id,$ids,true)) { return []; } $by[$id][]=$r; }
            if (count($by)!==count($ids)) { return []; }
            $assets=[];
            foreach ($ids as $id) { $a=$this->asset($by[$id]??[],$id);if ($a===null) { return []; } $assets[$id]=$a; }
            if ($this->evidence($posts,$meta)!==$session) { return []; }
            // Bind parent and attachment raw metadata in addition to the variant rows.
            $proof=[];
            foreach ($rows as $row) {
                $proof[]=['role'=>$row['role'],'id'=>(string)$row['object_id'],'parent'=>(string)$row['post_parent'],
                    'type'=>$row['post_type'],'status'=>$row['post_status'],'mime'=>$row['post_mime_type'],
                    'meta_id'=>$row['meta_id']===null?null:(string)$row['meta_id'],'key'=>$row['meta_key'],
                    'value_sha256'=>$row['meta_value']===null?null:hash('sha256',$row['meta_value'])];
            }
            $digest=hash('sha256',json_encode($proof,JSON_THROW_ON_ERROR|JSON_UNESCAPED_SLASHES));
            $this->checkDeadline();
            $this->assets=$assets;
            return $v+['coherent_read_sha256'=>$digest];
        } catch (\Throwable $e) { $this->assets=[];return []; }
    }

    /** Evidence cached only within the coherent variation read; next variation call clears it. */
    public function attachment(int $id): array { return $this->assets[$id]??[]; }

    private function identifier(mixed $name): string
    {
        if (!is_string($name)||!preg_match('/^[A-Za-z0-9_]+$/D',$name)) { throw new \RuntimeException('Invalid table'); }return '`'.$name.'`';
    }
    private function evidence(string $posts,string $meta): array
    {
        // Attestation is a trusted integration boundary, not a self-asserted config setting.
        $this->checkDeadline();
        $e=($this->attest)($this->db);
        $this->checkDeadline();
        foreach (['server','schema','session'] as $k) { if (!is_string($e[$k]??null)||$e[$k]==='') { throw new \RuntimeException('Unavailable session evidence'); } }
        foreach (['dedicated','read_only','autocommit','outside_transaction','no_reconnect','innodb_statement_snapshot','query_filters_absent','errors_suppressed','bounded_query_io','immutable_uploads_snapshot'] as $k) { if (($e[$k]??null)!==true) { throw new \RuntimeException('Unsafe session'); } }
        if (($e['environment']??null)!==$this->environment || ($e['posts']??null)!==trim($posts,'`') || ($e['postmeta']??null)!==trim($meta,'`') || ($e['uploads_root']??null)!==$this->uploadsRoot) { throw new \RuntimeException('Wrong target'); }
        ksort($e,SORT_STRING);return $e;
    }
    private function query(string $sql,array $args,array $e,string $posts,string $meta): array
    {
        if ($this->evidence($posts,$meta)!==$e) { throw new \RuntimeException('Changed session'); }
        $prepared=$this->db->prepare($sql,...$args);
        if (!is_string($prepared)||$prepared==='') { throw new \RuntimeException('Invalid query'); }
        $this->checkDeadline();
        $r=$this->db->get_results($prepared,'ARRAY_A');
        $this->checkDeadline();
        if (!is_array($r)||!array_is_list($r)||count($r)>self::MAX_ROWS||($this->db->last_error??null)!==''||$this->evidence($posts,$meta)!==$e) { throw new \RuntimeException('Unavailable coherent read'); }
        foreach ($r as $row) {
            $this->checkDeadline();
            $key=$row['meta_key']??null;$value=$row['meta_value']??null;$len=$row['meta_value_bytes']??null;
            if (!is_string($key)||strlen($key)>255||!is_string($value)) { throw new \RuntimeException('Missing or oversized metadata'); }
            $n=is_int($len)?$len:(is_string($len)&&preg_match('/^(0|[1-9][0-9]*)$/D',$len)&&(string)(int)$len===$len?(int)$len:-1);
            $cap=strtolower($key)==='_product_attributes'?65536:(strtolower($key)==='_bk_viorina_gallery_ids'?16384:4096);
            if ($n!==strlen($value)||$n>$cap||$n+strlen($key)>$this->remainingMetadata) { throw new \RuntimeException('Metadata budget exceeded'); }
            $this->remainingMetadata-=$n+strlen($key);
        }
        return $r;
    }
    private function now(): int { $n=$this->monotonicClock!==null?($this->monotonicClock)():hrtime(true);if (!is_int($n)||$n<0||$n>PHP_INT_MAX-self::MAX_ELAPSED_NS) { throw new \RuntimeException('Invalid clock'); }return $n; }
    private function checkDeadline(): void { $now=$this->now();if ($now<$this->lastClock||$now>=$this->deadline) { throw new \RuntimeException('Snapshot deadline exceeded'); }$this->lastClock=$now; }
    private static function id(mixed $v): ?int {if (is_int($v)) {return $v>0?$v:null;}if (!is_string($v)) {return null;}$i=(int)$v;return $i>0&&(string)$i===$v?$i:null;}
    private function variant(array $rows,string $key): array
    {
        $out=null;$meta=[];$seen=[];
        foreach ($rows as $r) {
            $id=self::id($r['object_id']??null);$parent=self::id($r['post_parent']??null);$mid=self::id($r['meta_id']??null);$k=$r['meta_key']??null;$v=$r['meta_value']??null;
            if (!$id||!$parent||!$mid||!is_string($k)||!is_string($v)||isset($seen[$mid])||isset($meta[$k])
                || (!in_array($k,self::VARIATION_KEYS,true)&&!preg_match('/^attribute_(?:[a-z0-9_-]|%[0-9a-f]{2})+$/D',$k))
                || ($r['role']??null)!=='variation'||($r['post_type']??null)!=='product_variation'||($r['post_status']??null)!=='publish') { throw new \RuntimeException('Invalid variant'); }
            $identity=['environment'=>$this->environment,'variation_id'=>$id,'parent_id'=>$parent];if ($out!==null&&$out!==$identity) { throw new \RuntimeException('Duplicate variant'); }$out=$identity;
            $meta[$k]=['meta_id'=>$mid,'key'=>$k,'value'=>$v];$seen[$mid]=true;
        }
        if ($out===null||($meta['_bk_viorina_key']['value']??null)!==$key) { throw new \RuntimeException('Missing variant'); }
        ksort($meta,SORT_STRING);return $out+['meta_rows'=>array_values($meta)];
    }
    private function assetIds(array $rows): array
    {
        $raw=array_column($rows,'value','key');$s=$raw['_bk_viorina_gallery_ids']??'';
        // Same bounded canonical integer-list format as the pure boundary; no object decode.
        if (strlen($s)>100000||!preg_match('/^a:(0|[1-9][0-9]*):\{(.*)\}$/sD',$s,$m)) { throw new \RuntimeException('Invalid list'); }
        $n=$m[1]==='0'?0:self::id($m[1]);if ($n===null||$n>128) { throw new \RuntimeException('Invalid count'); }
        $ids=[];$offset=0;
        for ($i=0;$i<$n;$i++) { if (!preg_match('/\Gi:(0|[1-9][0-9]*);i:([1-9][0-9]*);/',$m[2],$a,0,$offset)||$a[1]!==(string)$i||!($id=self::id($a[2]))||in_array($id,$ids,true)) { throw new \RuntimeException('Invalid item'); }$ids[]=$id;$offset+=strlen($a[0]); }
        if ($offset!==strlen($m[2])) { throw new \RuntimeException('Trailing bytes'); }
        if (array_key_exists('_thumbnail_id',$raw)) { $id=self::id($raw['_thumbnail_id']);if (!$id) { throw new \RuntimeException('Invalid direct'); }if (!in_array($id,$ids,true)) { $ids[]=$id; } }
        sort($ids,SORT_NUMERIC);return $ids;
    }
    private function parentAttributes(array $rows,array $v): bool
    {
        if (count($rows)!==1) { return false; }$r=$rows[0];$raw=$r['meta_value']??null;
        if (self::id($r['object_id']??null)!==$v['parent_id']||($r['post_type']??null)!=='product'||($r['post_status']??null)!=='publish'
            || ($r['meta_key']??null)!=='_product_attributes'||!self::id($r['meta_id']??null)||!is_string($raw)||strlen($raw)>65536) { return false; }
        $data=@unserialize($raw,['allowed_classes'=>false,'max_depth'=>8]);
        if (!is_array($data)||serialize($data)!==$raw) { return false; }
        $expected=[];$aliases=[];
        foreach ($data as $k=>$attr) {
            if (!is_string($k)||!is_array($attr)||!is_string($attr['name']??null)||!is_string($attr['value']??null)||!in_array($attr['is_variation']??null,[0,1,'0','1'],true)||!in_array($attr['is_taxonomy']??null,[0,1,'0','1'],true)||count(array_filter($attr,static fn($x)=>!is_scalar($x)))) { return false; }
            if (!in_array($attr['is_variation'],[1,'1'],true)) { continue; }
            // Use trusted actual Woo/WP canonicalization contract, not a guessed name mapping.
            if (($this->canonicalAttribute)($attr['name'])!==$k||!preg_match('/^(?:[a-z0-9_-]|%[0-9a-f]{2})+$/D',$k)) { return false; }
            $decoded=rawurldecode($k);
            if (isset($aliases[$decoded])||isset($expected['attribute_'.$k])) { return false; }
            // Supplier imports use local custom attributes. Global taxonomy term membership
            // is not proven by these exact rows, so refuse it rather than guessing.
            if (!in_array($attr['is_taxonomy'],[0,'0'],true)) { return false; }
            $options=array_map('trim',explode('|',$attr['value']));
            if (in_array('', $options,true)||count($options)!==count(array_unique($options))) { return false; }
            $aliases[$decoded]=true;$expected['attribute_'.$k]=$options;
        }
        $actual=[];foreach ($v['meta_rows'] as $m) { if (str_starts_with(strtolower($m['key']),'attribute_')) { $actual[$m['key']]=$m['value']; } }
        ksort($actual);ksort($expected);
        if (!$expected||array_keys($actual)!==array_keys($expected)) { return false; }
        foreach ($actual as $k=>$value) { if (!in_array($value,$expected[$k],true)) { return false; } }
        return true;
    }
    private function asset(array $rows,int $id): ?array
    {
        if (count($rows)!==2) { return null; }$m=[];$ids=[];
        foreach ($rows as $r) {
            $k=$r['meta_key']??null;$mid=self::id($r['meta_id']??null);$v=$r['meta_value']??null;
            if (self::id($r['object_id']??null)!==$id||($r['post_type']??null)!=='attachment'||($r['post_status']??null)!=='inherit'||!str_starts_with($r['post_mime_type']??'','image/')
                ||!$mid||isset($ids[$mid])||!is_string($k)||!in_array($k,['_wp_attached_file','_bk_viorina_image_hash'],true)||isset($m[$k])||!is_string($v)) { return null; }
            $m[$k]=$v;$ids[$mid]=true;
        }
        $hash=$m['_bk_viorina_image_hash']??'';if (!preg_match('/^[a-f0-9]{64}$/D',$hash)) { return null; }
        $actual=$this->hashOriginal($m['_wp_attached_file']??'');if ($actual!==$hash) { return null; }
        return ['environment'=>$this->environment,'attachment_id'=>$id,'stored_sha256'=>$hash,'actual_original_sha256'=>$actual,'original_verified'=>true];
    }
    private function hashOriginal(string $relative): ?string
    {
        // Local original-only bytes matching the immutable imported hash. Scaled/replaced
        // files whose bytes differ are held; no guessing or alternate/remote image lookup.
        if ($relative===''||str_contains($relative,"\0")||str_contains($relative,'\\')||str_contains($relative,':')||str_starts_with($relative,'/')) { return null; }
        foreach (explode('/',$relative) as $part) { if ($part===''||$part==='.'||$part==='..') { return null; } }
        $root=rtrim($this->uploadsRoot,'/');clearstatcache(true);if ($root===''||!str_starts_with($root,'/')||realpath($root)!==$root||!is_dir($root)) { return null; }
        $path=$root.'/'.$relative;if (realpath($path)!==$path||!is_file($path)) { return null; }
        $before=@lstat($path);if (!is_array($before)||($before['mode']&0170000)!==0100000||$before['size']<1||$before['size']>25*1024*1024||$before['size']>$this->remainingBytes) { return null; }
        $this->checkDeadline();
        $this->remainingBytes-=$before['size'];
        $f=@fopen($path,'rb');if ($f===false) { return null; }
        try {
            $opened=fstat($f);if (!$this->sameFile($before,$opened)) { return null; }
            $ctx=hash_init('sha256');$n=0;
            while ($n<$before['size']) {
                $this->checkDeadline();
                $chunk=fread($f,min(1024*1024,$before['size']-$n));
                $this->checkDeadline();
                if ($chunk===false||$chunk==='') { return null; }
                $n+=strlen($chunk);hash_update($ctx,$chunk);
            }
            $this->checkDeadline();$hash=hash_final($ctx);
            clearstatcache(true);if ($n!==$before['size']||!$this->sameFile($before,fstat($f))||!$this->sameFile($before,@lstat($path))||realpath($path)!==$path) { return null; }
            return $hash;
        } finally { fclose($f); }
    }
    private function sameFile(array $before,mixed $after): bool
    { if (!is_array($after)) { return false; }foreach (['dev','ino','mode','size','mtime','ctime'] as $k) { if ($before[$k]!==$after[$k]) { return false; } }return true; }
}
