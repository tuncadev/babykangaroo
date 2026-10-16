<?php
declare(strict_types=1);
namespace BabyKangaroo\Insights\Admin;

use BabyKangaroo\Insights\Filters;
use BabyKangaroo\Insights\Settings;

defined('ABSPATH') || exit;

/** Tracking switch, popularity window, excluded IPs, retention and «delete all statistics». */
final class SettingsPage implements Page
{
    public function __construct(private readonly Services $s) {}

    public function slug(): string { return 'bk-insights-settings'; }
    public function title(): string { return 'Налаштування'; }

    public function save(): void
    {
        $this->authorize('bk_insights_save');
        $invalid = $this->s->settings->save(
            !empty($_POST['enabled']),
            sanitize_textarea_field(wp_unslash((string) ($_POST['excluded_ips'] ?? ''))),
            (int) ($_POST['window_days'] ?? 30),
            (int) ($_POST['traffic_months'] ?? 13),
            (int) ($_POST['probe_days'] ?? 30)
        );
        $this->back($invalid ? ['invalid' => implode(', ', $invalid)] : ['saved' => 1]);
    }

    public function purge(): void
    {
        $this->authorize('bk_insights_purge');
        if (sanitize_text_field(wp_unslash((string) ($_POST['confirm'] ?? ''))) !== 'ВИДАЛИТИ') {
            $this->back(['purge' => 'confirm']);
        }
        $this->s->stats->purge();
        $this->back(['purge' => 'done']);
    }

    public function render(Filters $filters): void
    {
        Ui::open($this->slug(), 'Налаштування', 'Що рахувати, чиї візити не враховувати і як довго зберігати статистику.');
        $settings = $this->s->settings->get();
        $ip = filter_var((string) ($_SERVER['REMOTE_ADDR'] ?? ''), FILTER_VALIDATE_IP) ?: '';
        if (isset($_GET['saved'])) { echo '<div class="bki-note bki-note--ok">Налаштування збережено.</div>'; }
        if (!empty($_GET['invalid'])) { echo '<div class="bki-note bki-note--warn">Не збережено некоректні адреси: ' . esc_html(sanitize_text_field(wp_unslash((string) $_GET['invalid']))) . '</div>'; }
        if (($_GET['purge'] ?? '') === 'done') { echo '<div class="bki-note bki-note--ok">Усю статистику видалено.</div>'; }
        elseif (($_GET['purge'] ?? '') === 'confirm') { echo '<div class="bki-note bki-note--warn">Щоб видалити статистику, введіть слово ВИДАЛИТИ.</div>'; }
        $action = esc_url(admin_url('admin-post.php'));
        echo '<form class="bki-panel bki-form" method="post" action="' . $action . '"><input type="hidden" name="action" value="bk_insights_save">';
        wp_nonce_field('bk_insights_save');
        echo '<div class="bki-panel__head"><h2>Збір статистики</h2></div>';
        echo '<label class="bki-switch"><input type="checkbox" name="enabled" value="1" ' . checked($settings['enabled'], true, false) . '><span></span>Рахувати візити, джерела, ботів, перегляди, пошук, кошик і замовлення</label>';
        echo '<div class="bki-inline"><label class="bki-field"><b>Період популярності</b><select name="window_days">';
        foreach (Settings::WINDOWS as $window) { echo '<option value="' . $window . '" ' . selected($settings['window_days'], $window, false) . '>' . esc_html($window . ' днів') . '</option>'; }
        echo '</select><small>Скільки днів враховують «популярні» списки на вітрині.</small></label>';
        echo '<label class="bki-field"><b>Зберігати трафік, місяців</b><input type="number" name="traffic_months" min="1" max="36" value="' . esc_attr((string) $settings['traffic_months']) . '"><small>Джерела, боти, сторінки входу. 13 — щоб порівнювати рік до року.</small></label>';
        echo '<label class="bki-field"><b>Зберігати атаки, днів</b><input type="number" name="probe_days" min="7" max="365" value="' . esc_attr((string) $settings['probe_days']) . '"><small>Журнал «Безпеки».</small></label></div>';
        echo '<label class="bki-field"><b>Виключені IP-адреси</b><textarea name="excluded_ips" rows="7" spellcheck="false" placeholder="203.0.113.7&#10;198.51.100.0/24&#10;2001:db8::/32">' . esc_textarea(implode("\n", $settings['excluded_ips'])) . '</textarea>'
            . '<small>Одна адреса або діапазон (CIDR) на рядок. Візити людей з цих адрес не рахуються. Адреси перевіряються в пам’яті й ніде не зберігаються.</small></label>';
        if ($ip !== '') {
            echo '<p class="bki-myip">Ваша поточна IP-адреса: <code>' . esc_html($ip) . '</code> <button type="button" class="button" data-bk-add-ip="' . esc_attr($ip) . '">Додати до виключених</button>'
                . ($this->s->settings->excluded($ip) ? ' <span class="bki-badge">уже виключена</span>' : '') . '</p>';
        }
        echo '<p><button class="button button-primary button-hero">Зберегти</button></p></form>';
        echo '<section class="bki-panel bki-form"><div class="bki-panel__head"><h2>Як це працює</h2></div><ul class="bki-legend-list">'
            . '<li><b>Люди</b><small>Один запит на вкладку браузера: реферер і UTM-мітки визначають джерело. Без cookies аналітики й ідентифікаторів.</small></li>'
            . '<li><b>Боти</b><small>Розпізнаються на вітрині й перевіряються за IP-діапазонами або DNS власника. Підробки рахуються окремо.</small></li>'
            . '<li><b>Замовлення</b><small>Джерело зберігається в кошику WooCommerce при першому додаванні товару й переноситься в замовлення.</small></li>'
            . '<li><b>Атаки</b><small>Запити до .env, wp-config, .git, *.php тощо отримують 404 і рахуються за типом.</small></li></ul></section>';
        echo '<form class="bki-panel bki-danger" method="post" action="' . $action . '"><input type="hidden" name="action" value="bk_insights_purge">';
        wp_nonce_field('bk_insights_purge');
        echo '<div class="bki-panel__head"><h2>Видалити всю статистику</h2></div><p class="bki-hint">Товари, пошук, джерела, боти й атаки. Зробіть це перед запуском, щоб тестові візити не впливали на звіти. Дію не можна скасувати.</p>'
            . '<label class="bki-field"><b>Введіть ВИДАЛИТИ</b><input type="text" name="confirm" autocomplete="off"></label><p><button class="button bki-button-danger">Видалити статистику</button></p></form>';
        echo "<script>document.querySelector('[data-bk-add-ip]')?.addEventListener('click',function(){var t=document.querySelector('textarea[name=excluded_ips]');var ip=this.dataset.bkAddIp;if(!t.value.split(/\\s+/).includes(ip)){t.value=(t.value.trim()?t.value.trim()+'\\n':'')+ip;}t.focus();});</script>";
        Ui::close();
    }

    public function report(Filters $filters): ?array { return null; }

    private function authorize(string $action): void
    {
        if (!current_user_can(Ui::CAPABILITY)) { wp_die('Недостатньо прав.', '', ['response' => 403]); }
        check_admin_referer($action);
    }

    private function back(array $args): never
    {
        wp_safe_redirect(Ui::url($this->slug(), $args));
        exit;
    }
}
