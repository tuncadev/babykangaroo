<?php
declare(strict_types=1);
namespace BabyKangaroo\Addons;

defined('ABSPATH') || exit;

/** Product edit screen: one row per add-on price (same label = same add-on). */
final class AdminBox
{
    private const NONCE = 'bk_addons_nonce';

    public function __construct(private readonly AddonRepository $repository)
    {
    }

    public function register(): void
    {
        add_action('add_meta_boxes_product', fn () => add_meta_box('bk-addons', 'Додаткові опції (add-ons)', [$this, 'render'], 'product', 'normal', 'default'));
        add_action('woocommerce_admin_process_product_object', [$this, 'save']);
    }

    public function render(\WP_Post $post): void
    {
        $product = wc_get_product($post->ID);
        $rows = [];
        foreach ($product ? $this->repository->forProduct($product) : [] as $addon) {
            foreach ($addon['prices'] as $entry) {
                $when = $entry['when'] ?? [];
                $rows[] = ['label' => $addon['label'], 'attribute' => (string) array_key_first($when),
                           'value' => (string) ($when ? reset($when) : ''), 'price' => $entry['price'], 'cost' => $entry['cost'] ?? ''];
            }
        }
        $rows[] = ['label' => '', 'attribute' => '', 'value' => '', 'price' => '', 'cost' => ''];
        wp_nonce_field('bk_addons_save', self::NONCE);
        echo '<p>Покупець обирає ці опції окремо від варіанта; ціна додається до ціни варіанта. Умова (атрибут = значення) необов’язкова: '
            . 'наприклад, матрац з різною ціною для кожного розміру. Ціни продажу — цілі гривні.</p>';
        echo '<table class="widefat striped" id="bk-addons-table"><thead><tr><th>Назва опції</th><th>Атрибут (умова)</th><th>Значення</th>'
            . '<th>Ціна продажу, грн</th><th>Собівартість, грн</th></tr></thead><tbody>';
        foreach ($rows as $index => $row) {
            echo '<tr>';
            foreach (['label' => 'text', 'attribute' => 'text', 'value' => 'text', 'price' => 'number', 'cost' => 'number'] as $field => $type) {
                printf('<td><input type="%s" %s name="bk_addons[%d][%s]" value="%s" class="widefat"></td>', esc_attr($type),
                    $type === 'number' ? 'step="0.01" min="0"' : '', $index, esc_attr($field), esc_attr((string) $row[$field]));
            }
            echo '</tr>';
        }
        echo '</tbody></table><p><button type="button" class="button" id="bk-addons-add">Додати рядок</button></p>';
        echo "<script>document.getElementById('bk-addons-add').addEventListener('click',function(){var b=document.querySelector('#bk-addons-table tbody'),"
            . "r=b.lastElementChild.cloneNode(true),n=b.children.length;r.querySelectorAll('input').forEach(function(i){i.value='';i.name=i.name.replace(/\\[\\d+\\]/,'['+n+']');});b.appendChild(r);});</script>";
    }

    public function save(\WC_Product $product): void
    {
        if (! isset($_POST[self::NONCE]) || ! wp_verify_nonce(sanitize_text_field(wp_unslash($_POST[self::NONCE])), 'bk_addons_save')
            || ! current_user_can('edit_product', $product->get_id())) {
            return;
        }
        $existing = [];
        foreach ($this->repository->forProduct($product) as $addon) {
            $existing[$addon['label']] = $addon;
        }
        $grouped = [];
        foreach ((array) wp_unslash($_POST['bk_addons'] ?? []) as $row) {
            $label = trim((string) ($row['label'] ?? ''));
            if ($label === '' || ! is_numeric($row['price'] ?? null)) {
                continue;
            }
            $when = trim((string) ($row['attribute'] ?? '')) !== '' ? [trim((string) $row['attribute']) => trim((string) ($row['value'] ?? ''))] : [];
            $entry = ['when' => $when, 'price' => $row['price'], 'cost' => is_numeric($row['cost'] ?? null) ? $row['cost'] : null];
            // Keep supplier source cells of an unchanged entry so price-list updates stay traceable.
            foreach ($existing[$label]['prices'] ?? [] as $old) {
                if (($old['when'] ?? []) == $when && isset($old['cells'])) {
                    $entry['cells'] = $old['cells'];
                }
            }
            $grouped[$label] ??= ['id' => $existing[$label]['id'] ?? $label, 'label' => $label, 'prices' => []];
            $grouped[$label]['prices'][] = $entry;
        }
        $addons = $this->repository->sanitize(array_values($grouped));
        $addons ? $product->update_meta_data(AddonRepository::META, $addons) : $product->delete_meta_data(AddonRepository::META);
    }
}
