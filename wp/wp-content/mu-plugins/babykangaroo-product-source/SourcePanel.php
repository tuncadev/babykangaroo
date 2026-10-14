<?php
declare(strict_types=1);
namespace BabyKangaroo\Supplier;

defined('ABSPATH') || exit;

final class SourcePanel
{
    public function register(): void
    {
        add_action('add_meta_boxes_product', [$this, 'addPanel']);
    }

    public function addPanel(\WP_Post $post): void
    {
        if (get_post_meta($post->ID, '_bk_viorina_source_id', true)) {
            add_meta_box('babykangaroo-supplier-source', 'Viorina Deko — джерело та перевірка', [$this, 'render'], 'product', 'normal', 'default');
        }
    }

    public function render(\WP_Post $post): void
    {
        if (!current_user_can('edit_post', $post->ID)) {
            return;
        }
        echo '<p><strong>Імпортовано як чернетку. Перевірте відповідність варіантів, ціни, залишки та пакування перед публікацією.</strong></p>';
        echo '<p>Роздріб — документований мінімум; опт — закупівельна вартість (WooCommerce Cost of Goods Sold). Невідомі значення залишено порожніми. Дані фактичного складу не переносилися; стандартні складські значення WooCommerce не є підтвердженням наявності.</p>';
        echo '<p>ID джерела: <code>' . esc_html((string) get_post_meta($post->ID, '_bk_viorina_source_id', true)) . '</code></p>';
        $warnings = (array) get_post_meta($post->ID, '_bk_viorina_warnings', true);
        $missing = (array) get_post_meta($post->ID, '_bk_viorina_missing_variant_images', true);
        if ($missing) {
            $warnings[] = 'Немає окремого фото у джерельному записі варіантів: ' . implode(', ', $missing);
        }
        foreach ($warnings as $warning) {
            echo '<p>' . esc_html((string) $warning) . '</p>';
        }
        foreach (['dimensions' => 'Розміри з опису', 'packaging' => 'Пакування — клітинки джерела', 'price_evidence' => 'Прайс: первинні значення та клітинки'] as $key => $label) {
            echo '<details><summary>' . esc_html($label) . '</summary><pre style="white-space:pre-wrap;overflow-wrap:anywhere;max-height:360px;overflow:auto">';
            echo esc_html((string) wp_json_encode(get_post_meta($post->ID, '_bk_viorina_' . $key, true), JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT));
            echo '</pre></details>';
        }
        $documents = (array) get_post_meta($post->ID, '_bk_viorina_document_ids', true);
        if ($documents) {
            echo '<h4>Документи постачальника</h4><ul>';
            foreach ($documents as $id) {
                echo '<li><a href="' . esc_url((string) wp_get_attachment_url((int) $id)) . '" target="_blank" rel="noopener">' . esc_html(get_the_title((int) $id)) . ' — PDF</a></li>';
            }
            echo '</ul>';
        }
        $product = wc_get_product($post->ID);
        $ids = $product && $product->is_type('variable') ? $product->get_children() : [$post->ID];
        echo '<details><summary>Ціни й закупівельна вартість за варіантами</summary><table class="widefat"><thead><tr><th>ID варіанта</th><th>Мін. роздріб</th><th>Опт</th><th>Примітки</th></tr></thead><tbody>';
        foreach ($ids as $id) {
            $pricing = get_post_meta((int) $id, '_bk_viorina_pricing', true);
            if (!is_array($pricing)) {
                continue;
            }
            echo '<tr><td>' . esc_html((string) get_post_meta((int) $id, '_bk_viorina_variant', true)) . '</td><td>' . esc_html($pricing['regular_price'] ?? 'Не визначено') . '</td><td>' . esc_html($pricing['cost'] ?? 'Не визначено') . '</td><td>' . esc_html(implode(' ', $pricing['review_notes'])) . '</td></tr>';
        }
        echo '</tbody></table></details>';
    }
}
