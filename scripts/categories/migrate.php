<?php
/** Run with wp eval-file. Targeted taxonomy migration; no database synchronization. */
declare(strict_types=1);
final class BabyKangarooCategoryMigration
{
    private array $used = [];
    private array $terms = [];
    public function run(): void
    {
        $plan = json_decode((string) file_get_contents(__DIR__ . '/plan.json'), true, 512, JSON_THROW_ON_ERROR);
        $output = dirname(__DIR__, 2) . '/.agents/artifacts/categories';
        $beforeTerms = get_terms(['taxonomy' => 'product_cat', 'hide_empty' => false]);
        $targets = [];
        foreach ($plan['products'] as $row) {
            $ids = get_posts(['post_type'=>'product','post_status'=>['publish','draft'],'numberposts'=>2,'fields'=>'ids','meta_key'=>'_bk_viorina_source_id','meta_value'=>$row['source_id']]);
            if (count($ids) !== 1) { throw new RuntimeException('Ambiguous or missing product: ' . $row['source_id']); }
            $targets[$row['source_id']] = (int) $ids[0];
        }
        if (!file_exists($output . '/before.json')) {
            $snapshot = ['terms'=>array_map(static fn($term) => ['term'=>(array)$term,'meta'=>get_term_meta($term->term_id)], $beforeTerms),'products'=>[]];
            foreach ($targets as $id) { $snapshot['products'][$id] = wp_get_post_terms($id, 'product_cat', ['fields'=>'ids']); }
            file_put_contents($output . '/before.json', wp_json_encode($snapshot, JSON_PRETTY_PRINT|JSON_UNESCAPED_UNICODE));
        }
        $receipt = [];
        foreach ($plan['products'] as $row) {
            $parent = 0; $path = [];
            foreach ($row['path'] as $level) {
                $term = $this->ensure($level['name'], $level['slug'], $parent);
                $path[] = $term; $parent = $term;
            }
            $id = $targets[$row['source_id']];
            // Assign the leaf; ancestors are derived by WooCommerce and the storefront.
            $result = wp_set_object_terms($id, [$parent], 'product_cat');
            if (is_wp_error($result)) { throw new RuntimeException($result->get_error_message()); }
            foreach ($path as $term) {
                if (!get_term_meta($term, 'thumbnail_id', true) && get_post_thumbnail_id($id)) { update_term_meta($term, 'thumbnail_id', get_post_thumbnail_id($id)); }
            }
            wc_delete_product_transients($id);
            $receipt[] = ['id'=>$id,'name'=>$row['name'],'path'=>array_column($row['path'],'name'),'term_id'=>$parent];
        }
        foreach ($plan['root_order'] as $index=>$slug) { update_term_meta($this->terms[$slug], 'order', $index); }
        $removed = [];
        foreach ($beforeTerms as $term) {
            if (isset($this->used[$term->term_id]) || $term->term_id === (int)get_option('default_product_cat')) { continue; }
            // Never remove a category still used by any product, including other imports.
            $objects = get_objects_in_term($term->term_id, 'product_cat');
            $children = get_terms(['taxonomy'=>'product_cat','parent'=>$term->term_id,'hide_empty'=>false]);
            if (!is_wp_error($objects) && !$objects && !is_wp_error($children) && !$children) {
                $result = wp_delete_term($term->term_id, 'product_cat');
                if ($result && !is_wp_error($result)) { $removed[]=$term->name; }
            }
        }
        $summary = ['mapped_products'=>count($receipt),'used_categories'=>count($this->used),'removed_empty_legacy_categories'=>$removed,'products'=>$receipt];
        file_put_contents($output . '/receipt.json', wp_json_encode($summary, JSON_PRETTY_PRINT|JSON_UNESCAPED_UNICODE));
        echo wp_json_encode(['mapped_products'=>count($receipt),'used_categories'=>count($this->used),'removed_empty_legacy_categories'=>count($removed)]);
    }
    private function ensure(string $name, string $slug, int $parent): int
    {
        if (isset($this->terms[$slug])) { return $this->terms[$slug]; }
        $term = get_term_by('slug', $slug, 'product_cat');
        if (!$term) {
            $same = get_terms(['taxonomy'=>'product_cat','name'=>$name,'parent'=>$parent,'hide_empty'=>false]);
            $term = !is_wp_error($same) && $same ? $same[0] : null;
        }
        $result = $term ? wp_update_term($term->term_id, 'product_cat', ['name'=>$name,'slug'=>$slug,'parent'=>$parent])
            : wp_insert_term($name, 'product_cat', ['slug'=>$slug,'parent'=>$parent]);
        if (is_wp_error($result)) { throw new RuntimeException($result->get_error_message()); }
        $id = (int)$result['term_id']; $this->used[$id]=true; $this->terms[$slug]=$id;
        return $id;
    }
}
(new BabyKangarooCategoryMigration())->run();
