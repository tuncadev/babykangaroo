<?php
declare(strict_types=1);
/** Synthetic fixtures only: no WordPress, DB, network or media files. */
require_once __DIR__ . '/../../wp/wp-content/themes/babykangaroo/src/modules/Homepage/VariantExtraQuarantine.php';
use BabyKangaroo\Modules\Homepage\VariantExtraQuarantine as Q;

function asset(int $p, int $id, string $hash): array { return ['position' => $p, 'role' => $p === 1 ? 'source_main' : 'extra', 'attachment_id' => $id, 'sha256' => str_repeat($hash, 64)]; }
function entry(int $p, string $hash): array { return ['position' => $p, 'role' => 'extra', 'sha256' => str_repeat($hash,64)]; }
$source = ['variant_key' => 'variant:synthetic-family:fixture-A', 'variant_id' => 'fixture-A', 'offer_sku' => 'SYNTHETIC-A', 'source_record' => 1, 'source_revision' => str_repeat('a',64), 'direct_attachment_id' => null,
    'gallery' => [asset(1,1,'1'),asset(2,2,'2'),asset(3,3,'3'),asset(4,4,'4')]];
$approval = array_intersect_key($source,array_flip(['variant_key','variant_id','offer_sku','source_record','source_revision'])) + ['schema'=>1,'approved'=>true,'expected_direct_attachment_id'=>null,'expected_gallery_sha256'=>Q::galleryDigest($source['gallery']), 'exclude'=>[entry(4,'4'),entry(2,'2')]];
$checks=0;
function check(bool $ok,string $why):void { global $checks; ++$checks; if (!$ok) { throw new RuntimeException($why); } }
function hold(array $s, ?array $a, string $want):void { $r=Q::resolve($s,$a,true);check($r['state']===$want && $r['effective_gallery']===null && $r['exact_media_proven']===false && $r['excluded_positions']===[], $want); }
$r=Q::resolve($source,$approval);check($r['state']==='disabled' && $r['effective_gallery']===null,'default disabled');
$r=Q::resolve($source,null,true);check($r['state']==='no_override' && $r['effective_gallery']===$source['gallery'] && !$r['exact_media_proven'],'no override is not visual proof');
$original=$source;$r=Q::resolve($source,$approval,true);check($r['state']==='quarantined' && $r['effective_gallery']===[$source['gallery'][0],$source['gallery'][2]] && $r['excluded_positions']===[2,4] && !$r['exact_media_proven'] && $source===$original,'only scoped extras, original positions and source preserved');
foreach (['variant_key'=>'variant:synthetic-family:wrong','offer_sku'=>'SYNTHETIC-B','source_record'=>2,'source_revision'=>str_repeat('b',64)] as $key=>$value) { $a=$approval;$a[$key]=$value;hold($source,$a,'hold_identity_or_revision'); }
$a=$approval;$a['variant_id']='fixture-B';hold($source,$a,'hold_identity_or_revision');
$a=$approval;$a['approved']=false;hold($source,$a,'hold_unapproved');
$a=$approval;$a['approved']='true';hold($source,$a,'hold_unapproved');
$a=$approval;$a['schema']=2;hold($source,$a,'hold_unapproved');
$s=$source;$s['gallery'][1]['sha256']=str_repeat('e',64);hold($s,$approval,'hold_gallery_drift');
$s=$source;$s['gallery'][1]['attachment_id']=9;hold($s,$approval,'hold_gallery_drift');
$s=$source;[$s['gallery'][1],$s['gallery'][2]]=[$s['gallery'][2],$s['gallery'][1]];$s['gallery'][1]['position']=2;$s['gallery'][2]['position']=3;hold($s,$approval,'hold_gallery_drift');
$s=$source;$s['direct_attachment_id']=1;hold($s,$approval,'hold_gallery_drift');
$a=$approval;$a['exclude']=[entry(1,'1')];hold($source,$a,'hold_invalid_exclusions');
$a=$approval;$a['exclude']=[entry(2,'2')+[]];$a['exclude'][0]['role']='source_main';hold($source,$a,'hold_invalid_exclusions');
$a=$approval;$a['exclude']=[entry(9,'9')];hold($source,$a,'hold_position_role_or_hash');
$a=$approval;$a['exclude']=[entry(2,'3')];hold($source,$a,'hold_position_role_or_hash');
$a=$approval;$a['exclude']=[entry(2,'2'),entry(2,'2')];hold($source,$a,'hold_duplicate_exclusion');
$a=$approval;$a['exclude']=[entry(2,'2'),entry(2,'3')];hold($source,$a,'hold_duplicate_exclusion');
$s=$source;$s['direct_attachment_id']=2;$a=$approval;$a['expected_direct_attachment_id']=2;hold($s,$a,'hold_position_role_or_hash');
$s=$source;$s['gallery'][2]['attachment_id']=2;hold($s,$approval,'hold_invalid_source');
$s=$source;$s['gallery'][2]['sha256']=str_repeat('2',64);hold($s,$approval,'hold_invalid_source');
$s=$source;$s['gallery'][2]['position']=4;hold($s,$approval,'hold_invalid_source');
$s=$source;$s['variant_key']='variant:synthetic-family:wrong';hold($s,$approval,'hold_invalid_source');
$s=$source;unset($s['direct_attachment_id']);hold($s,$approval,'hold_invalid_source');
$a=$approval;$a['exclude']=[];hold($source,$a,'hold_invalid_exclusions');
// Cross-variant shared hash remains untouched unless separately and exactly approved.
$sibling=$source;$sibling['variant_key']='variant:synthetic-family:fixture-B';$sibling['variant_id']='fixture-B';$sibling['offer_sku']='SYNTHETIC-B';
hold($sibling,$approval,'hold_identity_or_revision');check(Q::resolve($sibling,null,true)['effective_gallery']===$sibling['gallery'],'no shared hash global removal');
$reordered=array_map(fn($x)=>array_reverse($x,true), $source['gallery']);check(Q::galleryDigest($reordered)===Q::galleryDigest($source['gallery']),'canonical field ordering');
echo "Variant extra quarantine: $checks checks passed\n";
