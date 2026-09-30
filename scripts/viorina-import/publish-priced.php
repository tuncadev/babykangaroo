<?php
$ids = get_posts(['post_type'=>'product','post_status'=>'draft','numberposts'=>-1,'fields'=>'ids','meta_key'=>'_bk_viorina_source_id']);
$published=[]; $unpriced=[];
foreach ($ids as $id) {
 $product=wc_get_product($id); $prices=[];
 foreach ($product->is_type('variable') ? $product->get_children() : [$id] as $child) {
  $p=wc_get_product($child);
  if ($p && $p->get_regular_price() !== '' && (float)$p->get_regular_price()>0 && get_post_meta($child,'_bk_viorina_minimum_retail',true) !== '') $prices[]=$p->get_regular_price();
 }
 if (!$prices) { $unpriced[]=$id; continue; }
 $product->set_status('publish'); $product->save(); $published[]=$id;
}
echo wp_json_encode(['published'=>count($published),'unpriced_drafts'=>count($unpriced),'published_ids'=>$published]);
