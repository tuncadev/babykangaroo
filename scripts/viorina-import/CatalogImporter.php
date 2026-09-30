<?php
declare(strict_types=1);
namespace BabyKangaroo\Import;

final class CatalogImporter
{
    private array $receipt = ['products' => [], 'errors' => []];

    public function __construct(
        private readonly array $plan,
        private readonly MediaImporter $media,
        private readonly string $reportPath,
        private readonly string $pricePolicy = 'documented-retail-and-wholesale',
    ) {
    }

    public function run(): void
    {
        foreach ($this->plan['products'] as $data) {
            try {
                $this->receipt['products'][] = $this->importProduct($data);
                \WP_CLI::log('Imported ' . $data['source_id']);
            } catch (\Throwable $error) {
                $this->receipt['errors'][$data['source_id']] = $error->getMessage();
                \WP_CLI::warning($data['source_id'] . ': ' . $error->getMessage());
            }
            $this->saveReceipt();
        }
        $this->saveReceipt();
        if ($this->receipt['errors'] || $this->media->report()['image_failures']) {
            \WP_CLI::error('Import recorded errors; see receipt. Re-running preserves source-key identity.');
        }
        \WP_CLI::success('Imported ' . count($this->receipt['products']) . ' draft products.');
    }

    private function existing(string $type, string $sourceKey): int
    {
        $ids = get_posts(['post_type' => $type, 'post_status' => ['draft', 'publish', 'private', 'pending', 'future', 'trash'],
            'fields' => 'ids', 'posts_per_page' => 2, 'meta_key' => '_bk_viorina_key', 'meta_value' => $sourceKey]);
        if (count($ids) > 1) {
            throw new \RuntimeException('Duplicate source-key records; reconcile before importing');
        }
        $id = $ids ? (int) $ids[0] : 0;
        if ($id && in_array(get_post_status($id), ['publish', 'trash'], true) && $type === 'product') {
            throw new \RuntimeException('Existing product is published or trashed; automatic update refused');
        }
        return $id;
    }

    private function importProduct(array $data): array
    {
        $key = 'product:' . $data['source_id'];
        $id = $this->existing('product', $key);
        $product = $data['type'] === 'variable' ? new \WC_Product_Variable($id) : new \WC_Product_Simple($id);
        $product->set_name($data['name']);
        $product->set_status('draft');
        $product->set_slug($data['source_id']);
        $product->set_sku($data['sku']);
        $product->set_description($this->description($data));
        $product->set_manage_stock(false);
        $categories = [];
        foreach ($data['categories'] as $category) {
            $term = term_exists($category, 'product_cat');
            if (!$term) {
                $term = wp_insert_term($category, 'product_cat');
            }
            if (is_wp_error($term)) {
                throw new \RuntimeException($term->get_error_message());
            }
            $categories[] = (int) (is_array($term) ? $term['term_id'] : $term);
        }
        $product->set_category_ids($categories);
        $attributes = [];
        foreach ($data['attributes'] as $index => $definition) {
            $attribute = new \WC_Product_Attribute();
            $attribute->set_id(0);
            $attribute->set_name($definition['name']);
            $attribute->set_options($definition['values']);
            $attribute->set_position($index);
            $attribute->set_visible(true);
            $attribute->set_variation($data['type'] === 'variable');
            $attributes[] = $attribute;
        }
        $product->set_attributes($attributes);
        $product->update_meta_data('_bk_viorina_key', $key);
        $product->update_meta_data('_bk_viorina_source_id', $data['source_id']);
        $product->update_meta_data('_bk_viorina_source_sha256', $this->plan['source_sha256']);
        $product->update_meta_data('_bk_viorina_price_policy', $this->pricePolicy);
        $product->update_meta_data('_bk_viorina_review_required', true);
        $product->update_meta_data('_bk_viorina_supplier_skus', array_values(array_unique(array_column($data['variants'], 'supplier_sku'))));
        $product->update_meta_data('_bk_viorina_dimensions', $data['source_dimensions_text']);
        $product->update_meta_data('_bk_viorina_packaging', $data['packaging_evidence']);
        $product->update_meta_data('_bk_viorina_price_evidence', $data['price_evidence']);
        $product->update_meta_data('_bk_viorina_documents', $data['supplier_documents']);
        $product->update_meta_data('_bk_viorina_warnings', $data['warnings']);
        if ($data['type'] === 'simple') {
            $this->sourceData($product, $data['variants'][0]);
            $this->prices($product, $data['variants'][0]);
        }
        $id = $product->save();
        $parentImages = [];
        $parentDocuments = [];
        $variationIds = [];
        $missingVariantImages = [];
        foreach ($data['variants'] as $row) {
            $images = $this->media->attachAll($row['images'], $id, $data['name'], 'image');
            $documents = $this->media->attachAll($row['images'], $id, $data['name'], 'document');
            $parentDocuments = array_merge($parentDocuments, $documents);
            $parentImages = array_merge($parentImages, $images);
            if (!$images) {
                $missingVariantImages[] = $row['source_variant'];
            }
            if ($data['type'] !== 'variable') {
                continue;
            }
            $vkey = 'variant:' . $data['source_id'] . ':' . $row['source_variant'];
            $variation = new \WC_Product_Variation($this->existing('product_variation', $vkey));
            $variation->set_parent_id($id);
            $variation->set_status('publish'); // Parent remains draft; variants are enabled for its review.
            $variation->set_sku($row['sku']);
            $variation->set_description(wp_kses_post($row['description_html']));
            $variation->set_manage_stock(false);
            $options = [];
            foreach ($row['options'] as $name => $value) {
                $options[sanitize_title($name)] = $value;
            }
            $variation->set_attributes($options);
            $variation->set_image_id($images[0] ?? 0);
            $variation->update_meta_data('_bk_viorina_key', $vkey);
            $variation->update_meta_data('_bk_viorina_gallery_ids', $images);
            $variation->update_meta_data('_bk_viorina_document_ids', $documents);
            $variation->update_meta_data('_bk_viorina_review_required', true);
            $this->sourceData($variation, $row);
            $this->prices($variation, $row);
            $variationIds[] = $variation->save();
        }
        $parentImages = array_values(array_unique($parentImages));
        $product->update_meta_data('_bk_viorina_document_ids', array_values(array_unique($parentDocuments)));
        $product->set_image_id($parentImages[0] ?? 0);
        $product->set_gallery_image_ids(array_slice($parentImages, 1));
        $product->update_meta_data('_bk_viorina_missing_variant_images', $missingVariantImages);
        $product->save();
        if ($data['type'] === 'variable') {
            \WC_Product_Variable::sync($id);
        }
        wc_delete_product_transients($id);
        return ['source_id' => $data['source_id'], 'product_id' => $id, 'type' => $data['type'],
            'variation_ids' => $variationIds, 'source_records' => count($data['variants']),
            'images' => count($parentImages), 'documents' => count(array_unique($parentDocuments)), 'missing_variant_images' => $missingVariantImages,
            'edit_url' => admin_url('post.php?post=' . $id . '&action=edit')];
    }

    private function sourceData(\WC_Product $product, array $row): void
    {
        $product->update_meta_data('_bk_viorina_variant', $row['source_variant']);
        $product->update_meta_data('_bk_viorina_record', $row['source_record']);
        $product->update_meta_data('_bk_viorina_supplier_sku', $row['supplier_sku']);
        $product->update_meta_data('_bk_viorina_source_fields', $row['source_fields']);
        $product->update_meta_data('_bk_viorina_source_sha256', $this->plan['source_sha256']);
    }

    private function prices(\WC_Product $product, array $row): void
    {
        $pricing = $row['pricing'];
        $regular = $pricing['regular_price'];
        $cost = $pricing['cost'];
        $product->set_regular_price($regular ?? '');
        $product->set_sale_price('');
        $product->set_price($regular ?? '');
        $product->set_cogs_value($cost === null ? null : (float) $cost);
        if ($product instanceof \WC_Product_Variation) {
            $product->set_cogs_value_is_additive(false);
        }
        $product->update_meta_data('_bk_viorina_pricing', $pricing);
        $product->update_meta_data('_bk_viorina_minimum_retail', $regular);
        $product->update_meta_data('_bk_viorina_wholesale_cost', $cost);
    }

    private function description(array $data): string
    {
        $description = wp_kses_post($data['description_html']);
        if ($data['packaging_evidence']) {
            $description .= '<h2>Пакування — дані постачальника</h2><p>Розміри транспортних місць наведено окремо від габаритів товару. Варіант та комплектацію необхідно звірити перед відправленням.</p><table><tbody>';
            foreach ($data['packaging_evidence'] as $cell) {
                $row = (int) preg_replace('/\D/', '', $cell['cell']);
                $label = '';
                foreach ($data['price_evidence']['cells'] as $item) {
                    if (in_array($item['cell'], ['A'.$row, 'B'.$row], true)) {
                        $label = (string) $item['value'];
                    }
                }
                $description .= '<tr><th>' . esc_html($label ?: 'Продовження пакування / джерельний рядок ' . $row) . '</th><td>' . esc_html((string) $cell['value']) . '</td></tr>';
            }
            $description .= '</tbody></table>';
        }
        foreach ($data['supplier_documents'] as $doc) {
            $description .= '<details><summary>' . esc_html(pathinfo($doc['path'], PATHINFO_FILENAME)) . '</summary>' . wpautop(esc_html($doc['text'])) . '</details>';
        }
        return $description;
    }

    private function saveReceipt(): void
    {
        $receipt = array_merge($this->receipt, $this->media->report(), [
            'source_sha256' => $this->plan['source_sha256'], 'status' => 'draft', 'price_policy' => $this->pricePolicy,
            'currency' => get_option('woocommerce_currency'), 'dimension_unit' => get_option('woocommerce_dimension_unit'),
            'weight_unit' => get_option('woocommerce_weight_unit'), 'saved_at' => gmdate('c'),
        ]);
        file_put_contents($this->reportPath, wp_json_encode($receipt, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT));
    }
}
