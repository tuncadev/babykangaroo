<?php
/** Offline supplier-row ownership fixtures. No WordPress boot, filesystem writes or provider calls. */
require_once __DIR__ . '/../../wp/wp-content/themes/babykangaroo/src/modules/Homepage/VariantMedia.php';
use BabyKangaroo\Modules\Homepage\VariantMedia;

function wc_attribute_label($key, $product) { return $key; }
function wp_get_attachment_image_url($id, $size) {
    return $GLOBALS['urls'][$id] ?? false;
}
final class FixtureVariant {
    public function __construct(private int $id, private int $main, private mixed $gallery, private array $attributes) {}
    public function is_type($type) { return $type === 'variation'; }
    public function get_id() { return $this->id; }
    public function get_image_id($context = 'view') { return $context === 'edit' ? $this->main : 999; }
    public function get_meta($key, $single, $context) { return $key === '_bk_viorina_gallery_ids' && $context === 'edit' ? $this->gallery : null; }
    public function get_variation_attributes($prefix) { return $this->attributes; }
}
function v($id, $main, $gallery, $color, $mechanism = 'base') {
    return new FixtureVariant($id, $main, $gallery, ['Колір' => $color, 'Механізм' => $mechanism]);
}
function fixture($variants) { return VariantMedia::forProducts($variants); }
function expect($condition, $message) { global $checks; ++$checks; if (!$condition) throw new RuntimeException($message); }
$checks = 0;
$none = ['image' => '', 'gallery' => []];
$GLOBALS['urls'] = [1=>'/blue.png',2=>'/blue-extra.png',3=>'/amber.png',4=>'/amber-extra.png',5=>'/blue.png',999=>'/parent-mixed.png'];
$media = fixture([v(10,1,[1,2],'blue'),v(11,3,[3,4],'amber')]);
expect($media[10]===['image'=>'/blue.png','gallery'=>['/blue-extra.png']] && $media[11]===['image'=>'/amber.png','gallery'=>['/amber-extra.png']], 'Different colors use only their own source row, not parent union');
$media = fixture([v(10,1,[1,2],'blue','base'),v(11,1,[1,2],'blue','lift')]);
expect($media[10]===$media[11] && $media[10]['image']==='/blue.png', 'Same explicit color with different mechanism may reuse row-proven images');
$media = fixture([v(10,0,[1,2],'blue'),v(11,3,null,'amber'),v(12,3,[4],'amber'),v(13,8,[8],'amber')]);
expect($media[10]===$none && $media[11]===$none && $media[12]===$none && $media[13]===$none, 'Missing direct ID, metadata, exact ownership or attachment URL cannot inherit a main');
$media = fixture([v(10,1,[1,2],'blue'),v(11,1,[1,4],'amber')]);
expect($media[10]===$none && $media[11]===$none, 'Conflicting explicit color main is rejected even when shared attachment is imported into both rows');
$media = fixture([v(10,1,[1,2],'blue'),v(11,3,[3,2,4],'amber')]);
expect($media[10]===['image'=>'/blue.png','gallery'=>[]] && $media[11]===['image'=>'/amber.png','gallery'=>['/amber-extra.png']], 'Cross-color extra is omitted without invalidating distinct main images');
$media = fixture([v(10,1,[1,2],'blue'),v(11,5,[5],'amber')]);
expect($media[10]===$none && $media[11]===$none, 'Distinct attachment IDs with identical file URL cannot be called distinct colors');
$media = fixture([v(10,1,[1,2],'blue'),v(11,1,[1],'')]);
expect($media[10]===$none && $media[11]===$none, 'Unknown or wildcard sibling color is not evidence of safe reuse');
$media = fixture([v(10,1,[1,2],'blue'),v(11,1,null,'amber')]);
expect($media[10]===$none && $media[11]===$none, 'An unverified direct sibling assignment can still conflict');
echo "Variant media ownership: $checks checks passed\n";
