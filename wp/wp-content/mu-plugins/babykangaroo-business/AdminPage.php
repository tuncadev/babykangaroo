<?php
declare(strict_types=1);
namespace BabyKangaroo\Business;

defined('ABSPATH') || exit;

/** «Дані магазину» screen: edit the business details shown in the storefront's legal documents and contacts. */
final class AdminPage
{
    private const SLUG = 'bk-business';
    private const CAPABILITY = 'manage_woocommerce';

    public function __construct(private readonly Details $details)
    {
    }

    public function register(): void
    {
        add_action('admin_menu', function (): void {
            add_menu_page('Дані магазину', 'Дані магазину', self::CAPABILITY, self::SLUG, [$this, 'render'], 'dashicons-id-alt', 57);
        });
        add_action('admin_post_bk_business_save', [$this, 'save']);
    }

    public function save(): void
    {
        if (!current_user_can(self::CAPABILITY)) {
            wp_die('Недостатньо прав.', '', ['response' => 403]);
        }
        check_admin_referer('bk_business_save');
        $errors = $this->details->save(wp_unslash($_POST));
        $args = $errors ? ['invalid' => rawurlencode(implode(', ', $errors))] : ['saved' => 1];
        wp_safe_redirect(add_query_arg(array_merge(['page' => self::SLUG], $args), admin_url('admin.php')));
        exit;
    }

    public function render(): void
    {
        if (!current_user_can(self::CAPABILITY)) {
            wp_die('Недостатньо прав.', '', ['response' => 403]);
        }
        $values = $this->details->get();
        echo '<div class="wrap bk-business"><h1>Дані магазину</h1>';
        echo '<p class="description">Ці дані показуються в документах на сторінці «Правила магазину» (оферта, повернення, гарантія, конфіденційність, продавець), у контактах і в даних для пошукових систем. Зміни з’являються на сайті протягом хвилини.</p>';
        if (isset($_GET['saved'])) {
            echo '<div class="notice notice-success"><p>Дані збережено.</p></div>';
        }
        if (!empty($_GET['invalid'])) {
            echo '<div class="notice notice-error"><p>Нічого не збережено. Перевірте поля: ' . esc_html(sanitize_text_field(rawurldecode(wp_unslash((string) $_GET['invalid'])))) . '.</p></div>';
        }
        $modified = $this->details->modified();
        if ($modified !== '') {
            echo '<p>Востаннє змінено: ' . esc_html(wp_date('d.m.Y H:i', (int) strtotime($modified))) . '</p>';
        }
        echo '<form method="post" action="' . esc_url(admin_url('admin-post.php')) . '"><input type="hidden" name="action" value="bk_business_save">';
        wp_nonce_field('bk_business_save');
        $group = '';
        foreach (Details::FIELDS as $key => [$label, $type, $section, $help, $required]) {
            if ($section !== $group) {
                echo ($group === '' ? '' : '</tbody></table>') . '<h2>' . esc_html($section) . '</h2><table class="form-table" role="presentation"><tbody>';
                $group = $section;
            }
            echo '<tr><th scope="row"><label for="bk-' . esc_attr($key) . '">' . esc_html($label) . ($required ? ' <span aria-hidden="true">*</span>' : '') . '</label></th><td>';
            $this->field($key, $type, $values[$key], $required);
            if ($help !== '') {
                echo '<p class="description">' . esc_html($help) . '</p>';
            }
            echo '</td></tr>';
        }
        echo '</tbody></table>';
        submit_button('Зберегти');
        echo '</form></div>';
    }

    private function field(string $key, string $type, mixed $value, bool $required): void
    {
        $id = 'bk-' . $key;
        $attributes = ' id="' . esc_attr($id) . '" name="' . esc_attr($key) . '"' . ($required ? ' required' : '');
        switch ($type) {
            case 'checkbox':
                echo '<input type="checkbox" id="' . esc_attr($id) . '" name="' . esc_attr($key) . '" value="1" ' . checked((bool) $value, true, false) . '>';
                return;
            case 'days':
                echo '<fieldset id="' . esc_attr($id) . '">';
                foreach (Details::DAYS as $day => $short) {
                    echo '<label style="margin-right:12px"><input type="checkbox" name="work_days[]" value="' . esc_attr($day) . '" ' . checked(in_array($day, (array) $value, true), true, false) . '> ' . esc_html($short) . '</label>';
                }
                echo '</fieldset>';
                return;
            case 'number':
                echo '<input type="number" class="small-text"' . $attributes . ' value="' . esc_attr((string) $value) . '">';
                return;
            default:
                echo '<input type="' . esc_attr($type) . '" class="regular-text"' . $attributes . ' value="' . esc_attr((string) $value) . '">';
        }
    }
}
