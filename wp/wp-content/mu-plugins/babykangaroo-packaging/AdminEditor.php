<?php
declare(strict_types=1);
namespace BabyKangaroo\Packaging;

use BabyKangaroo\Addons\AddonRepository;

defined('ABSPATH') || exit;

/**
 * «Пакування» on the product edit screen: box tables for the product (or the default of all variations),
 * for each add-on price entry, and one per variation inside the variation panel. Rows are added and
 * removed freely; saving updates WooCommerce's weight and size through WooSync.
 */
final class AdminEditor
{
    private const NONCE = 'bk_packaging_nonce';

    public function __construct(
        private readonly PackagingRepository $repository,
        private readonly WooSync $sync,
        private readonly ?AddonRepository $addons,
    ) {
    }

    public function register(): void
    {
        add_action('add_meta_boxes_product', fn () => add_meta_box('bk-packaging', 'Пакування (місця для ТТН)', [$this, 'render'], 'product', 'normal', 'default'));
        // After the add-ons box (priority 10) has saved, so add-on lists are matched against the current add-ons.
        add_action('woocommerce_admin_process_product_object', [$this, 'save'], 20);
        add_action('woocommerce_product_after_variable_attributes', [$this, 'renderVariation'], 20, 3);
        add_action('woocommerce_admin_process_variation_object', [$this, 'saveVariation'], 20, 2);
        add_action('admin_footer-post.php', [$this, 'assets']);
        add_action('admin_footer-post-new.php', [$this, 'assets']);
    }

    public function render(\WP_Post $post): void
    {
        $product = wc_get_product($post->ID);
        if (!$product) {
            return;
        }
        wp_nonce_field('bk_packaging_save', self::NONCE);
        echo '<p>Кожне місце (коробка) з документа виробника: вага, кг та довжина × ширина × висота, см. Кількість місць не обмежена. '
            . 'Після збереження вага WooCommerce = сума місць, розмір = найбільше місце. Ці дані йдуть у ТТН.</p>';
        $variable = $product->is_type('variable');
        self::table('bk_packaging[product]', $this->repository->own($product), $variable ? 'Усі варіанти (за замовчуванням)' : 'Товар',
            $variable ? 'Варіант без власного пакування відправляється в цих місцях. Власне пакування варіанта (напр. з підйомним механізмом) — у вкладці «Варіації».' : '');
        foreach ($this->addonEntries($product) as $index => $entry) {
            printf('<input type="hidden" name="bk_packaging[addon_keys][%d]" value="%s">', $index, esc_attr((string) wp_json_encode(['addon' => $entry['addon'], 'when' => $entry['when']])));
            self::table("bk_packaging[addons][$index]", $entry['boxes'], 'Опція: ' . $entry['title'], 'Додається до відправлення, лише коли покупець обрав цю опцію.',
                "bk_packaging[addon_included][$index]", $entry['included']);
        }
    }

    public function save(\WC_Product $product): void
    {
        if (!isset($_POST[self::NONCE]) || !wp_verify_nonce(sanitize_text_field(wp_unslash($_POST[self::NONCE])), 'bk_packaging_save')
            || !current_user_can('edit_product', $product->get_id())) {
            return;
        }
        $posted = (array) wp_unslash($_POST['bk_packaging'] ?? []);
        $invalid = [];
        $this->repository->setOwn($product, Boxes::sanitize((array) ($posted['product'] ?? []), $invalid));
        self::report($invalid, $product->is_type('variable') ? 'Усі варіанти' : 'Товар');
        $lists = [];
        foreach ((array) ($posted['addon_keys'] ?? []) as $index => $key) {
            $key = json_decode((string) $key, true);
            if (!is_array($key) || empty($key['addon'])) {
                continue;
            }
            $invalid = [];
            $lists[] = ['addon' => sanitize_title((string) $key['addon']), 'when' => array_map('sanitize_text_field', (array) ($key['when'] ?? [])),
                        'boxes' => Boxes::sanitize((array) ($posted['addons'][$index] ?? []), $invalid),
                        'included' => !empty($posted['addon_included'][$index])];
            self::report($invalid, 'Опція ' . $key['addon']);
        }
        $this->repository->setAddonLists($product, $lists);
        $this->sync->product($product);
    }

    public function renderVariation(int $loop, array $data, \WP_Post $post): void
    {
        $variation = wc_get_product($post->ID);
        if (!$variation) {
            return;
        }
        $parent = wc_get_product($variation->get_parent_id());
        $inherited = $parent ? $this->repository->own($parent) : [];
        echo '<div class="form-row form-row-full bk-packaging-variation">';
        printf('<input type="hidden" name="bk_variation_packaging_present[%d]" value="1">', $loop);
        self::table("bk_variation_packaging[$loop]", $this->repository->own($variation), 'Пакування цього варіанта',
            $inherited ? 'Порожньо = місця товару (' . Boxes::summary($inherited) . ').' : 'Порожньо = місця товару (ще не задані).');
        echo '</div>';
    }

    public function saveVariation(\WC_Product_Variation $variation, int $loop): void
    {
        if (empty($_POST['bk_variation_packaging_present'][$loop]) || !current_user_can('edit_product', $variation->get_parent_id())) {
            return;
        }
        $invalid = [];
        $rows = (array) wp_unslash($_POST['bk_variation_packaging'][$loop] ?? []);
        $this->repository->setOwn($variation, Boxes::sanitize($rows, $invalid));
        self::report($invalid, 'Варіант #' . $variation->get_id());
        $this->sync->variation($variation);
    }

    /** @return list<array{addon: string, when: array, title: string, boxes: list<array>, included: bool}> One per add-on price entry. */
    private function addonEntries(\WC_Product $product): array
    {
        if (!$this->addons) {
            return [];
        }
        $lists = $this->repository->addonLists($product);
        $entries = [];
        foreach ($this->addons->forProduct($product) as $addon) {
            foreach ($addon['prices'] ?? [] as $price) {
                $when = (array) ($price['when'] ?? []);
                $boxes = [];
                $included = false;
                foreach ($lists as $list) {
                    if ($list['addon'] === $addon['id'] && PackagingRepository::sameWhen((array) ($list['when'] ?? []), $when)) {
                        $boxes = Boxes::sanitize((array) $list['boxes']);
                        $included = !empty($list['included']);
                    }
                }
                $condition = implode(', ', array_map(static fn ($name, $value): string => "$name = $value", array_keys($when), $when));
                $entries[] = ['addon' => $addon['id'], 'when' => $when, 'title' => $addon['label'] . ($condition ? " ($condition)" : ''), 'boxes' => $boxes, 'included' => $included];
            }
        }
        return $entries;
    }

    private static function table(string $name, array $boxes, string $title, string $hint, string $includedName = '', bool $included = false): void
    {
        echo '<div class="bk-boxes" data-name="' . esc_attr($name) . '"><p><strong>' . esc_html($title) . '</strong>'
            . ' <span class="bk-boxes__total"></span></p>';
        if ($hint !== '') {
            echo '<p class="description">' . esc_html($hint) . '</p>';
        }
        if ($includedName !== '') {
            printf('<p><label><input type="checkbox" name="%s" value="1"%s> Без окремого місця (входить у пакування товару)</label></p>',
                esc_attr($includedName), checked($included, true, false));
        }
        echo '<table class="widefat striped bk-boxes__table"><thead><tr><th>Місце</th><th>Вага, кг</th><th>Довжина, см</th><th>Ширина, см</th><th>Висота, см</th><th></th></tr></thead><tbody>';
        foreach (array_values($boxes) as $index => $box) {
            self::row($name, $index, $box);
        }
        echo '</tbody></table><p><button type="button" class="button bk-boxes__add">Додати місце</button></p>';
        echo '<template class="bk-boxes__template">';
        self::row($name, '__i__', []);
        echo '</template></div>';
    }

    private static function row(string $name, int|string $index, array $box): void
    {
        echo '<tr><td class="bk-boxes__number"></td>';
        foreach (['weight' => '0.01', 'length' => '0.1', 'width' => '0.1', 'height' => '0.1'] as $field => $step) {
            printf('<td><input type="number" min="0" step="%s" name="%s[%s][%s]" value="%s" class="small-text bk-boxes__%s"></td>',
                esc_attr($step), esc_attr($name), esc_attr((string) $index), esc_attr($field), esc_attr(isset($box[$field]) ? (string) $box[$field] : ''), esc_attr($field));
        }
        echo '<td><button type="button" class="button-link-delete bk-boxes__remove" aria-label="Видалити місце">Видалити</button></td></tr>';
    }

    /** @param list<int> $rows */
    private static function report(array $rows, string $where): void
    {
        if ($rows && class_exists(\WC_Admin_Meta_Boxes::class)) {
            \WC_Admin_Meta_Boxes::add_error(sprintf('Пакування «%s»: рядки %s не збережено — потрібні вага й усі три розміри більше нуля.', $where, implode(', ', $rows)));
        }
    }

    /** Row add/remove and the running total; delegated, so it also works in variation panels loaded later. */
    public function assets(): void
    {
        if (get_post_type() !== 'product') {
            return;
        }
        echo '<style>.bk-boxes{margin:0 0 16px}.bk-boxes__table input{width:7em}.bk-boxes__number{width:4em}.bk-boxes__total{color:#50575e;margin-left:6px}'
            . '.bk-packaging-variation{border-top:1px solid #eee;padding-top:8px}</style>';
        echo <<<'JS'
<script>
(function () {
  function refresh(root) {
    var rows = root.querySelectorAll('tbody tr'), weight = 0;
    rows.forEach(function (row, index) {
      row.querySelector('.bk-boxes__number').textContent = index + 1;
      weight += parseFloat((row.querySelector('.bk-boxes__weight').value || '0').replace(',', '.')) || 0;
    });
    root.querySelector('.bk-boxes__total').textContent = rows.length ? '— місць: ' + rows.length + ', разом ' + (Math.round(weight * 100) / 100) + ' кг' : '— місць немає';
  }
  function changed(root) {
    refresh(root);
    var panel = root.closest('.woocommerce_variation');
    if (panel) { panel.classList.add('variation-needs-update'); jQuery('button.cancel-variation-changes, button.save-variation-changes').prop('disabled', false); }
  }
  document.addEventListener('click', function (event) {
    var root = event.target.closest('.bk-boxes');
    if (!root) return;
    if (event.target.closest('.bk-boxes__add')) {
      var body = root.querySelector('tbody'), index = Date.now() % 1000000;
      body.insertAdjacentHTML('beforeend', root.querySelector('.bk-boxes__template').innerHTML.replace(/__i__/g, index));
      changed(root);
    } else if (event.target.closest('.bk-boxes__remove')) {
      event.target.closest('tr').remove();
      changed(root);
    }
  });
  document.addEventListener('input', function (event) {
    var root = event.target.closest('.bk-boxes');
    if (root) changed(root);
  });
  function init() { document.querySelectorAll('.bk-boxes').forEach(refresh); }
  init();
  if (window.jQuery) jQuery('#woocommerce-product-data').on('woocommerce_variations_loaded', init);
})();
</script>
JS;
    }
}
