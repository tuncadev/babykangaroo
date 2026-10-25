<?php
declare(strict_types=1);
namespace BabyKangaroo\Insights\Admin;

use BabyKangaroo\Insights\Filters;
use BabyKangaroo\Insights\IgLinks;

defined('ABSPATH') || exit;

/** Editor for the /ig tiles: title, shop page, post label (utm_content) and an optional image. Newest first. */
final class IgPage implements Page
{
    public function __construct(private readonly IgLinks $links) {}

    public function slug(): string { return 'bk-insights-ig'; }
    public function title(): string { return 'Instagram /ig'; }

    public function register(): void
    {
        add_action('admin_post_bk_insights_ig_save', [$this, 'save']);
    }

    public function render(Filters $filters): void
    {
        $storefront = untrailingslashit((string) (get_option('babykangaroo_settings')['frontend_url'] ?? home_url()));
        Ui::open($this->slug(), 'Instagram /ig', 'Сторінка для посилання в біо Instagram: ' . $storefront . '/ig. Кожна плитка веде на товар чи сторінку магазину з міткою поста, тож «Пости й оголошення» покажуть, який пост привів покупців.');
        if (isset($_GET['saved'])) { echo '<div class="notice notice-success"><p>Плитки збережено. Вітрина оновиться за кілька хвилин.</p></div>'; }
        $rows = $this->links->all();
        $rows = array_merge([['title' => '', 'path' => '', 'content' => '', 'image' => '']], $rows, [['title' => '', 'path' => '', 'content' => '', 'image' => '']]);
        echo '<form class="bki-panel bki-form" method="post" action="' . esc_url(admin_url('admin-post.php')) . '"><input type="hidden" name="action" value="bk_insights_ig_save">';
        wp_nonce_field('bk_insights_ig_save');
        echo '<div class="bki-panel__head"><h2>Плитки (нові — зверху)</h2></div><table class="widefat striped"><thead><tr><th>Назва плитки</th><th>Сторінка магазину</th><th>Мітка поста (utm_content)</th><th>Зображення (https, необов’язково)</th></tr></thead><tbody>';
        foreach ($rows as $i => $row) {
            echo '<tr>'
                . '<td><input type="text" class="widefat" name="ig[' . $i . '][title]" value="' . esc_attr($row['title']) . '" placeholder="Ліжечко Кенгуру — новинка"></td>'
                . '<td><input type="text" class="widefat" name="ig[' . $i . '][path]" value="' . esc_attr($row['path']) . '" placeholder="/product/…"></td>'
                . '<td><input type="text" class="widefat" name="ig[' . $i . '][content]" value="' . esc_attr($row['content']) . '" placeholder="reel-2026-11-03-krovatka"></td>'
                . '<td><input type="url" class="widefat" name="ig[' . $i . '][image]" value="' . esc_attr($row['image']) . '" placeholder="порожньо — фото товару"></td></tr>';
        }
        echo '</tbody></table><p class="description">Порожній рядок зверху — для нового поста; щоб прибрати плитку, очистіть її назву. Мітка — латиницею: тип, дата й тема, наприклад reel-2026-11-03-krovatka. Для товару фото береться автоматично. Максимум ' . IgLinks::MAX . ' плиток.</p>'
            . '<p><button class="button button-primary">Зберегти</button> <a class="button" href="' . esc_url($storefront . '/ig') . '" target="_blank" rel="noopener">Відкрити /ig</a></p></form>';
        Ui::close();
    }

    public function save(): void
    {
        if (!current_user_can(Ui::CAPABILITY)) { wp_die('Недостатньо прав.', '', ['response' => 403]); }
        check_admin_referer('bk_insights_ig_save');
        $rows = isset($_POST['ig']) && is_array($_POST['ig']) ? wp_unslash($_POST['ig']) : [];
        $this->links->save(array_values($rows));
        wp_safe_redirect(add_query_arg(['page' => $this->slug(), 'saved' => 1], admin_url('admin.php')));
        exit;
    }

    public function report(Filters $filters): ?array { return null; }
}
