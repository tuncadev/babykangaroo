<?php
declare(strict_types=1);
namespace BabyKangaroo\Modules\Homepage;

final class VariantMediaApprovalStore
{
    public function __construct(private readonly VariantMediaSourceSnapshot $snapshots, private readonly VariantMediaApprovalProvider $provider, private readonly string $environment) {}

    /** Opt-in, read-only. Any uncertain source or generation state returns null effective gallery. */
    public function resolve(string $key, bool $enabled=false): array
    {
        if (!$enabled) { return self::hold('disabled'); }
        try {
            $pointer=$this->provider->activeDigest();
            if (!self::hash($pointer)) { return self::hold('hold_generation'); }
            $bytes=$this->provider->verifiedGeneration($pointer);
            if (!is_string($bytes) || hash('sha256',$bytes)!==$pointer) { return self::hold('hold_generation'); }
            $g=json_decode($bytes,true,64,JSON_THROW_ON_ERROR);
            // Reject noncanonical/duplicate JSON members and unrecognized generation schema.
            if (!is_array($g) || self::encodeGeneration($g)!==$bytes || ($g['schema']??null)!==1
                || ($g['environment']??null)!==$this->environment || $this->environment===''
                || ($g['scope_complete']??null)!==true || !self::hash($g['approval_receipt_sha256']??null)
                || !is_array($g['protected_keys']??null) || !array_is_list($g['protected_keys'])
                || !is_array($g['records']??null) || !array_is_list($g['records'])) { return self::hold('hold_generation'); }
            $protected=[];
            foreach ($g['protected_keys'] as $k) {
                if (!is_string($k) || !str_starts_with($k,'variant:') || isset($protected[$k])) { return self::hold('hold_generation'); }
                $protected[$k]=true;
            }
            $records=[];
            foreach ($g['records'] as $r) {
                if (!is_array($r) || !is_string($r['variant_key']??null) || $r['variant_key']==='' || isset($records[$r['variant_key']])
                    || !isset($protected[$r['variant_key']]) || !self::hash($r['snapshot_sha256']??null) || !is_array($r['policy']??null)
                    || ($r['policy']['variant_key']??null)!==$r['variant_key'] || !self::hash($r['evidence_receipt_sha256']??null)) { return self::hold('hold_generation'); }
                $records[$r['variant_key']]=$r;
            }
            $before=$this->snapshots->read($key);
            if ($before===null || $before['environment']!==$this->environment) { return self::hold('hold_source'); }
            $r=$records[$key]??null;
            if ($r===null && isset($protected[$key])) { return self::hold('hold_missing_approval'); }
            if ($r!==null && $r['snapshot_sha256']!==$before['fingerprint']) { return self::hold('hold_source_drift'); }
            $result=VariantExtraQuarantine::resolve($before['source'],$r['policy']??null,true);
            // Re-read both source evidence and pointer; the real adapter needs a coherent
            // snapshot/atomic publication protocol, rather than claiming a DB transaction here.
            $after=$this->snapshots->read($key);
            if ($after!==$before || $this->provider->activeDigest()!==$pointer) { return self::hold('hold_drift'); }
            return $result;
        } catch (\Throwable $e) { return self::hold('hold_generation'); }
    }

    /** Canonical generation bytes for synthetic fixture construction only; not a signing method. */
    public static function encodeGeneration(array $g): string
    {
        $canonical=static function(array $a)use(&$canonical):array {
            if (!array_is_list($a)) { ksort($a,SORT_STRING); }
            foreach ($a as $k=>$v) { if (is_array($v)) { $a[$k]=$canonical($v); } }
            return $a;
        };
        return json_encode($canonical($g),JSON_THROW_ON_ERROR|JSON_UNESCAPED_SLASHES|JSON_UNESCAPED_UNICODE);
    }
    private static function hash(mixed $v):bool {return is_string($v)&&preg_match('/^[a-f0-9]{64}$/D',$v)===1;}
    private static function hold(string $state):array {return ['state'=>$state,'effective_gallery'=>null,'excluded_positions'=>[],'exact_media_proven'=>false];}
}
