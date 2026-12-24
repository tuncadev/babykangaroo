<?php
declare(strict_types=1);
namespace BabyKangaroo\Modules\Homepage;

final class VariantMediaSourceSnapshot
{
    private const KEYS = ['_sku','_bk_viorina_key','_bk_viorina_variant','_bk_viorina_record','_bk_viorina_source_sha256','_bk_viorina_gallery_ids','_thumbnail_id'];

    public function __construct(private readonly VariantMediaMetadataSource $source, private readonly string $environment) {}

    /** Null means hold, not a missing-thumbnail fallback. No raw error escapes. */
    public function read(string $key): ?array
    {
        try {
            $row = $this->source->variation($key);
            if ($this->environment === '' || ($row['environment'] ?? null) !== $this->environment
                || !self::positive($row['variation_id'] ?? null) || !self::positive($row['parent_id'] ?? null)
                || $row['variation_id'] === $row['parent_id'] || !is_array($row['meta_rows'] ?? null) || !array_is_list($row['meta_rows'])) { return null; }
            $raw = []; $metaIds = [];
            foreach ($row['meta_rows'] as $m) {
                if (!is_array($m) || !self::positive($m['meta_id'] ?? null) || !is_string($m['key'] ?? null)
                    || !is_string($m['value'] ?? null) || isset($raw[$m['key']]) || isset($metaIds[$m['meta_id']])
                    || (!in_array($m['key'], self::KEYS, true) && !preg_match('/^attribute_(?:[a-z0-9_-]|%[0-9a-f]{2})+$/D', $m['key']))) { return null; }
                $raw[$m['key']] = ['meta_id'=>$m['meta_id'], 'value'=>$m['value']];
                $metaIds[$m['meta_id']] = true;
            }
            foreach (array_diff(self::KEYS, ['_thumbnail_id']) as $k) { if (!isset($raw[$k])) { return null; } }
            $value = static fn(string $k): string => $raw[$k]['value'];
            $variant = $value('_bk_viorina_variant'); $sku = $value('_sku'); $revision = $value('_bk_viorina_source_sha256');
            $record = self::decimal($value('_bk_viorina_record'));
            if ($value('_bk_viorina_key') !== $key || !str_starts_with($key, 'variant:') || !str_ends_with($key, ':' . $variant)
                || $variant === '' || trim($variant) !== $variant || $sku === '' || trim($sku) !== $sku || $record === null || !self::hash($revision)) { return null; }
            $direct = isset($raw['_thumbnail_id']) ? self::decimal($value('_thumbnail_id')) : null;
            if (isset($raw['_thumbnail_id']) && $direct === null) { return null; } // empty/zero are NOT absence
            $ids = self::parseGallery($value('_bk_viorina_gallery_ids'));
            if ($ids === null) { return null; }
            $attrs = [];
            foreach ($raw as $k=>$m) {
                if (str_starts_with($k,'attribute_')) {
                    if ($m['value'] === '' || trim($m['value']) !== $m['value']) { return null; }
                    $attrs[$k]=$m['value'];
                }
            }
            if (!$attrs) { return null; }
            ksort($attrs,SORT_STRING); ksort($raw,SORT_STRING);
            $gallery = []; $assetFingerprints = [];
            // Check direct attachment evidence as well, even if it is not in the gallery.
            foreach (array_values(array_unique(array_merge($ids, $direct === null ? [] : [$direct]))) as $id) {
                $a = $this->source->attachment($id);
                // The provider must verify both identities and hash the actual original bytes.
                if (($a['environment'] ?? null) !== $this->environment || ($a['attachment_id'] ?? null) !== $id
                    || ($a['original_verified'] ?? null) !== true || !self::hash($a['stored_sha256'] ?? null)
                    || ($a['actual_original_sha256'] ?? null) !== $a['stored_sha256']) { return null; }
                $assetFingerprints[$id] = ['id'=>$id,'sha256'=>$a['actual_original_sha256']];
            }
            foreach ($ids as $i=>$id) { $gallery[]=['position'=>$i+1,'role'=>$i===0?'source_main':'extra','attachment_id'=>$id,'sha256'=>$assetFingerprints[$id]['sha256']]; }
            if (VariantExtraQuarantine::galleryDigest($gallery) === null) { return null; }
            ksort($assetFingerprints,SORT_NUMERIC);
            $policySource=['variant_key'=>$key,'variant_id'=>$variant,'offer_sku'=>$sku,'source_record'=>$record,'source_revision'=>$revision,'direct_attachment_id'=>$direct,'gallery'=>$gallery];
            // Hash raw byte values (including invalid UTF8) explicitly; never expose raw values.
            $rawProof=[];
            foreach ($raw as $k=>$m) { $rawProof[$k]=['meta_id'=>$m['meta_id'],'sha256'=>hash('sha256',$m['value'])]; }
            $coherent=$row['coherent_read_sha256']??null;
            if (array_key_exists('coherent_read_sha256',$row)&&!self::hash($coherent)) { return null; }
            $proof=['coherent_read_sha256'=>$coherent,'environment'=>$this->environment,'variation_id'=>$row['variation_id'],'parent_id'=>$row['parent_id'],'raw_meta'=>$rawProof,'thumbnail_present'=>isset($raw['_thumbnail_id']),'asset_evidence'=>array_values($assetFingerprints)];
            return ['environment'=>$this->environment,'source'=>$policySource,'fingerprint'=>hash('sha256',json_encode($proof,JSON_THROW_ON_ERROR|JSON_UNESCAPED_SLASHES))];
        } catch (\Throwable $e) { return null; }
    }

    /** Strict canonical serialization for the importer's integer-list format; never unserialize objects. */
    private static function parseGallery(string $raw): ?array
    {
        if (strlen($raw)>100000 || !preg_match('/^a:(0|[1-9][0-9]*):\{(.*)\}$/sD',$raw,$m)) { return null; }
        $count=$m[1]==='0'?0:self::decimal($m[1]);
        if ($count===null || $count>5000) { return null; }
        $list=[];$offset=0;$seen=[];
        for ($i=0;$i<$count;$i++) {
            if (!preg_match('/\Gi:(0|[1-9][0-9]*);i:([1-9][0-9]*);/',$m[2],$a,0,$offset) || $a[1]!== (string)$i) { return null; }
            $id=self::decimal($a[2]);if ($id===null || isset($seen[$id])) { return null; }
            $list[]=$id;$seen[$id]=true;$offset+=strlen($a[0]);
        }
        return $offset===strlen($m[2])?$list:null;
    }
    private static function positive(mixed $v): bool { return is_int($v)&&$v>0; }
    private static function decimal(string $v): ?int { $i=(int)$v;return $i>0&&(string)$i===$v?$i:null; }
    private static function hash(mixed $v): bool { return is_string($v)&&preg_match('/^[a-f0-9]{64}$/D',$v)===1; }
}
