<?php
declare(strict_types=1);
namespace BabyKangaroo\Modules\Homepage;

/**
 * Homepage options on Products → Categories (owner decisions 2026-10-16):
 * - «Картка на головній» with a position: the «Кожній мрії — своє місце» cards (the first 10 by position);
 * - «Вибрана»: its products open the homepage product grid, before all others;
 * - «Не показувати на головній»: its products stay out of the homepage grid, its tabs and showcases
 *   (e.g. king-size beds); the catalogue, menu and search still show them.
 */
final class CategoryOptions
{
    public const CARD = 'bk_home_card';
    public const STARRED = 'bk_home_starred';
    public const HIDDEN = 'bk_home_hidden';
    private const NONCE = 'babykangaroo_category_home';

    public function register(): void
    {
        add_action('product_cat_add_form_fields', [$this, 'addFields']);
        add_action('product_cat_edit_form_fields', [$this, 'editFields']);
        add_action('created_product_cat', [$this, 'save']);
        add_action('edited_product_cat', [$this, 'save']);
        add_filter('manage_edit-product_cat_columns', [$this, 'columns']);
        add_filter('manage_product_cat_custom_column', [$this, 'column'], 10, 3);
    }

    /** @return array{card: ?int, starred: bool, hidden: bool} */
    public static function of(int $termId): array
    {
        $card = get_term_meta($termId, self::CARD, true);
        return [
            'card' => $card === '' ? null : (int) $card,
            'starred' => get_term_meta($termId, self::STARRED, true) === '1',
            'hidden' => get_term_meta($termId, self::HIDDEN, true) === '1',
        ];
    }

    public function addFields(): void
    {
        wp_nonce_field(self::NONCE, self::NONCE);
        echo '<div class="form-field"><label>Головна сторінка</label>';
        $this->inputs(['card' => null, 'starred' => false, 'hidden' => false]);
        echo '</div>';
    }

    public function editFields(\WP_Term $term): void
    {
        echo '<tr class="form-field"><th scope="row">Головна сторінка</th><td>';
        wp_nonce_field(self::NONCE, self::NONCE);
        $this->inputs(self::of($term->term_id));
        echo '</td></tr>';
    }

    /** @param array{card: ?int, starred: bool, hidden: bool} $values */
    private function inputs(array $values): void
    {
        printf('<p><label>Картка в блоці «Кожній мрії — своє місце», позиція: <input type="number" name="%s" value="%s" min="1" max="99" style="width:5em"></label><br><span class="description">Порожньо — без картки. Показуються перші 10 за позицією.</span></p>', esc_attr(self::CARD), esc_attr($values['card'] === null ? '' : (string) $values['card']));
        printf('<p><label><input type="checkbox" name="%s" value="1"%s> Вибрана: товари цієї категорії першими в добірці на головній</label></p>', esc_attr(self::STARRED), checked($values['starred'], true, false));
        printf('<p><label><input type="checkbox" name="%s" value="1"%s> Не показувати на головній (товари лишаються в каталозі, меню й пошуку)</label></p>', esc_attr(self::HIDDEN), checked($values['hidden'], true, false));
    }

    public function save(int $termId): void
    {
        if (!isset($_POST[self::NONCE]) || !wp_verify_nonce(sanitize_text_field(wp_unslash($_POST[self::NONCE])), self::NONCE) || !current_user_can('manage_product_terms')) {
            return;
        }
        $card = isset($_POST[self::CARD]) ? trim(sanitize_text_field(wp_unslash($_POST[self::CARD]))) : '';
        if ($card === '' || !ctype_digit($card)) {
            delete_term_meta($termId, self::CARD);
        } else {
            update_term_meta($termId, self::CARD, max(1, min(99, (int) $card)));
        }
        foreach ([self::STARRED, self::HIDDEN] as $key) {
            empty($_POST[$key]) ? delete_term_meta($termId, $key) : update_term_meta($termId, $key, '1');
        }
    }

    /** @param array<string, string> $columns */
    public function columns(array $columns): array
    {
        return $columns + ['bk_home' => 'Головна'];
    }

    public function column(string $output, string $column, int $termId): string
    {
        if ($column !== 'bk_home') {
            return $output;
        }
        $values = self::of($termId);
        $marks = array_filter([
            $values['card'] !== null ? 'Картка №' . $values['card'] : '',
            $values['starred'] ? '★ Вибрана' : '',
            $values['hidden'] ? 'Прихована' : '',
        ]);
        return $marks ? esc_html(implode(' · ', $marks)) : '—';
    }
}
