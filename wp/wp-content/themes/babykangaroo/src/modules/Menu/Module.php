<?php
declare(strict_types=1);
namespace BabyKangaroo\Modules\Menu;

use BabyKangaroo\Classes\Contracts\ModuleInterface;

/** Appearance > Меню каталогу: the storefront menu is the product-category tree, so this edits its order. */
final class Module implements ModuleInterface
{
    private const SLUG = 'babykangaroo-menu';
    private const ACTION = 'babykangaroo_save_menu';

    public function register(): void
    {
        add_action('admin_menu', [$this, 'menu']);
        add_action('admin_enqueue_scripts', [$this, 'assets']);
        add_action('admin_post_' . self::ACTION, [$this, 'save']);
    }

    public function menu(): void
    {
        add_theme_page('Меню каталогу', 'Меню', 'manage_options', self::SLUG, [$this, 'render']);
    }

    public function assets(string $hook): void
    {
        if ($hook === 'appearance_page_' . self::SLUG) { wp_enqueue_script('jquery-ui-sortable'); }
    }

    public function render(): void
    {
        if (!current_user_can('manage_options')) { return; }
        $groups = $this->groups();
        $action = self::ACTION;
        $saved = isset($_GET['saved']);
        require get_template_directory() . '/templates/admin/menu.php';
    }

    public function save(): void
    {
        if (!current_user_can('manage_options')) { wp_die('Недостатньо прав.', '', 403); }
        check_admin_referer(self::ACTION);
        $known = $this->groups();
        $order = isset($_POST['order']) && is_array($_POST['order']) ? wp_unslash($_POST['order']) : [];
        foreach ($order as $parent => $ids) {
            $allowed = array_column($known[(int) $parent]['terms'] ?? [], 'id');
            if (!$allowed || !is_array($ids)) { continue; }
            $position = 0;
            foreach (array_filter(array_map('intval', $ids), fn (int $id) => in_array($id, $allowed, true)) as $id) {
                update_term_meta($id, 'order', $position++);
            }
        }
        wp_safe_redirect(add_query_arg(['page' => self::SLUG, 'saved' => 1], admin_url('themes.php')));
        exit;
    }

    /** @return array<int, array{title: string, terms: list<array{id: int, name: string, count: int}>}> siblings keyed by parent term id */
    private function groups(): array
    {
        $terms = get_terms(['taxonomy' => 'product_cat', 'hide_empty' => false, 'orderby' => 'menu_order', 'order' => 'ASC']);
        if (is_wp_error($terms)) { return []; }
        $default = (int) get_option('default_product_cat');
        $names = [0 => 'Головне меню'];
        foreach ($terms as $term) { $names[$term->term_id] = $term->name; }
        $groups = [];
        foreach ($terms as $term) {
            if ($term->term_id === $default) { continue; }
            $groups[$term->parent] ??= ['title' => $term->parent ? 'Підкатегорії: ' . $names[$term->parent] : $names[0], 'terms' => []];
            $groups[$term->parent]['terms'][] = ['id' => $term->term_id, 'name' => $term->name, 'count' => (int) $term->count];
        }
        ksort($groups);
        return $groups;
    }
}
