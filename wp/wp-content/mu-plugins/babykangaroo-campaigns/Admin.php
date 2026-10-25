<?php
declare(strict_types=1);
namespace BabyKangaroo\Campaigns;
defined('ABSPATH') || exit;

final class Admin
{
    public function __construct(private readonly Settings $settings) {}
    public function register(): void
    {
        add_action('admin_menu', function (): void {
            add_menu_page('Кампанії', 'Кампанії', 'manage_woocommerce', 'bk-campaigns', [$this,'render'], 'dashicons-megaphone', 58);
        });
    }
    private function text(string $name, string $label, string $value): void
    {
        echo '<p><label><strong>' . esc_html($label) . '</strong><br><textarea class="large-text" rows="2" name="' . esc_attr(Settings::OPTION . $name) . '">' . esc_textarea($value) . '</textarea></label></p>';
    }
    private function product(string $name, string $label, string $value, array $products): void
    {
        echo '<p><label><strong>' . esc_html($label) . '</strong><br><select name="' . esc_attr(Settings::OPTION . $name) . '"><option value="">Автоматично з категорії</option>';
        foreach ($products as $product) {
            echo '<option value="' . esc_attr($product->get_slug()) . '" ' . selected($value, $product->get_slug(), false) . '>' . esc_html($product->get_name()) . '</option>';
        }
        echo '</select></label></p>';
    }
    public function render(): void
    {
        if (!current_user_can('manage_woocommerce')) { return; }
        $data = $this->settings->get();
        $products = function_exists('wc_get_products') ? wc_get_products(['limit'=>-1,'status'=>'publish','orderby'=>'title','order'=>'ASC']) : [];
        $terms = get_terms(['taxonomy'=>'product_cat','hide_empty'=>false]);
        echo '<div class="wrap"><h1>Кампанії</h1><p>Сторінки /campaigns. Товари добираються з категорій WooCommerce разом із дочірніми категоріями. Ціни, варіанти й кошик завжди беруться з каталогу. Збереження оновлює кеш вітрини.</p>';
        settings_errors('bk_campaigns');
        echo '<form method="post" action="options.php">'; settings_fields('bk_campaigns');
        $labels = ['heroEyebrow'=>'Надзаголовок','heroTitle'=>'Головний заголовок','heroAccent'=>'Акцент заголовка','heroLead'=>'Вступ','roomTitle'=>'Кімната: заголовок','roomAccent'=>'Кімната: акцент','roomLead'=>'Кімната: вступ'];
        foreach ($labels as $key => $label) { $this->text('['.$key.']', $label, $data[$key]); }
        foreach (['featuredSlug'=>'Товар у головному блоці','roomWhiteSlug'=>'Кімната: перший корпус','roomOakSlug'=>'Кімната: другий корпус'] as $key => $label) {
            $this->product('['.$key.']', $label, $data[$key], $products);
        }
        echo '<h2>Добірки</h2><p>Для «Ліжок з ящиками» додатково перевіряється згадка ящика у даних товару. Порожній перелік категорій вимикає добірку.</p>';
        foreach ($data['families'] as $key => $family) {
            echo '<details style="background:#fff;padding:16px;margin:12px 0;border:1px solid #ddd"><summary><strong>' . esc_html($family['label']) . '</strong></summary>';
            foreach (['label'=>'Назва','title'=>'Заголовок','accent'=>'Акцент','intro'=>'Вступ','note'=>'Підпис фото'] as $field => $label) { $this->text('[families]['.$key.']['.$field.']', $label, $family[$field]); }
            $this->product('[families]['.$key.'][imageSlug]', 'Зображення з товару', $family['imageSlug'], $products);
            if ($key !== 'all' && !is_wp_error($terms)) {
                echo '<p><strong>Категорії (разом із дочірніми)</strong></p>';
                foreach ($terms as $term) {
                    echo '<label style="display:inline-block;margin:6px 18px 6px 0"><input type="checkbox" name="' . esc_attr(Settings::OPTION . '[families]['.$key.'][terms][]') . '" value="' . esc_attr($term->slug) . '" ' . checked(in_array($term->slug, $family['terms'], true), true, false) . '> ' . esc_html($term->name . ' (' . $term->slug . ')') . '</label>';
                }
            }
            echo '</details>';
        }
        submit_button('Зберегти кампанії'); echo '</form></div>';
    }
}
