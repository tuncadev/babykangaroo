<?php
declare(strict_types=1);
namespace BabyKangaroo\Insights;

defined('ABSPATH') || exit;

/** «Product Analytics» admin page: live visitors, overview (KPIs, daily chart, popular products, searches), bots and AI crawlers, settings. */
final class AdminPage
{
    private const SLUG = 'bk-insights';
    private const CAPABILITY = 'manage_woocommerce';

    public function __construct(private readonly Settings $settings, private readonly StatsRepository $stats, private readonly LiveVisitors $live, private readonly BotStats $bots)
    {
    }

    public function register(): void
    {
        add_action('admin_menu', fn () => add_menu_page('Product Analytics', 'Product Analytics', self::CAPABILITY, self::SLUG, [$this, 'render'], 'dashicons-chart-area', 56));
        add_action('admin_post_bk_insights_save', [$this, 'save']);
        add_action('admin_post_bk_insights_purge', [$this, 'purge']);
        add_action('wp_ajax_bk_insights_live', [$this, 'liveJson']);
    }

    public function save(): void
    {
        $this->authorize('bk_insights_save');
        $invalid = $this->settings->save(
            !empty($_POST['enabled']),
            sanitize_textarea_field(wp_unslash((string) ($_POST['excluded_ips'] ?? ''))),
            (int) ($_POST['window_days'] ?? 30)
        );
        $this->back('settings', $invalid ? ['invalid' => implode(', ', $invalid)] : ['saved' => 1]);
    }

    public function purge(): void
    {
        $this->authorize('bk_insights_purge');
        if (sanitize_text_field(wp_unslash((string) ($_POST['confirm'] ?? ''))) !== 'ВИДАЛИТИ') {
            $this->back('settings', ['purge' => 'confirm']);
        }
        $this->stats->purge();
        $this->back('settings', ['purge' => 'done']);
    }

    public function liveJson(): void
    {
        if (!current_user_can(self::CAPABILITY)) {
            wp_send_json_error(null, 403);
        }
        check_ajax_referer('bk_insights_live');
        wp_send_json_success($this->live->snapshot());
    }

    public function render(): void
    {
        if (!current_user_can(self::CAPABILITY)) {
            wp_die('Недостатньо прав.', '', ['response' => 403]);
        }
        $tab = in_array($_GET['tab'] ?? '', ['settings', 'bots'], true) ? (string) $_GET['tab'] : 'overview';
        $days = in_array((int) ($_GET['days'] ?? 0), Settings::WINDOWS, true) ? (int) $_GET['days'] : $this->settings->get()['window_days'];
        $url = admin_url('admin.php?page=' . self::SLUG);
        echo '<div class="wrap bk-insights">';
        $this->styles();
        echo '<header class="bki-head"><div><h1>Product Analytics</h1><p>Анонімна статистика вітрини: без cookies, ідентифікаторів відвідувачів і збережених IP-адрес.</p></div>';
        echo '<nav class="bki-tabs"><a href="' . esc_url($url) . '" class="' . ($tab === 'overview' ? 'is-active' : '') . '">Огляд</a>'
            . '<a href="' . esc_url($url . '&tab=bots') . '" class="' . ($tab === 'bots' ? 'is-active' : '') . '">Боти та AI</a>'
            . '<a href="' . esc_url($url . '&tab=settings') . '" class="' . ($tab === 'settings' ? 'is-active' : '') . '">Налаштування</a></nav></header>';
        match ($tab) {
            'settings' => $this->renderSettings(),
            'bots' => $this->renderBots($days, $url . '&tab=bots'),
            default => $this->renderOverview($days, $url),
        };
        echo '</div>';
    }

    private function renderOverview(int $days, string $url): void
    {
        $settings = $this->settings->get();
        if (!$settings['enabled']) {
            echo '<div class="bki-note bki-note--warn">Збір статистики вимкнено в налаштуваннях.</div>';
        }
        $this->renderLive();
        echo '<div class="bki-period">';
        foreach (Settings::WINDOWS as $window) {
            echo '<a class="' . ($window === $days ? 'is-active' : '') . '" href="' . esc_url($url . '&days=' . $window) . '">' . esc_html($window . ' днів') . '</a>';
        }
        echo '</div>';
        $totals = $this->stats->totals($days);
        $cards = ['views' => ['Перегляди товарів', 'visibility'], 'direct' => ['Прямі заходи', 'external'], 'search' => ['Відкрито з пошуку', 'search'],
                  'searches' => ['Пошукові запити', 'editor-help'], 'cart' => ['Додано в кошик', 'cart'], 'checkout' => ['Оформлено', 'clipboard'], 'paid' => ['Оплачено онлайн', 'money-alt']];
        echo '<section class="bki-cards">';
        foreach ($cards as $key => [$label, $icon]) {
            echo '<article class="bki-card"><span class="dashicons dashicons-' . esc_attr($icon) . '"></span><b>' . esc_html(number_format_i18n($totals[$key] ?? 0)) . '</b><small>' . esc_html($label) . '</small></article>';
        }
        echo '</section>';
        $this->renderChart($this->stats->daily($days));
        echo '<section class="bki-grid">';
        $this->renderProducts('Популярні товари', 'Бал = перегляди + 2 × кошик + 3 × оформлення + 4 × онлайн-оплата; свіжі дні важать більше.', $this->stats->top($days, 'score', 10));
        echo '<div class="bki-stack">';
        $this->renderSearches('Що шукають', $this->stats->searches($days, 10), false);
        $this->renderSearches('Шукали, але не знайшли', $this->stats->searches($days, 10, true), true);
        echo '</div></section>';
        echo '<section class="bki-grid bki-grid--three">';
        $this->renderProducts('Прямі заходи', 'Відкрито з Google, соцмереж або за посиланням.', $this->stats->top($days, 'direct', 5), 'direct');
        $this->renderProducts('З пошуку', 'Відкрито з підказок або результатів пошуку.', $this->stats->top($days, 'search', 5), 'search');
        $this->renderProducts('У кошик', 'Найчастіше додають у кошик.', $this->stats->top($days, 'cart', 5), 'cart');
        echo '</section>';
    }

    /** Search engines, AI crawlers and link previews seen by the storefront (recognised by user agent in its proxy). */
    private function renderBots(int $days, string $url): void
    {
        echo '<div class="bki-period">';
        foreach (Settings::WINDOWS as $window) {
            echo '<a class="' . ($window === $days ? 'is-active' : '') . '" href="' . esc_url($url . '&days=' . $window) . '">' . esc_html($window . ' днів') . '</a>';
        }
        echo '</div>';
        $bots = $this->bots->bots($days);
        $totals = array_fill_keys(array_keys(BotStats::GROUPS), 0);
        foreach ($bots as $row) { $totals[$row['bot_group']] = ($totals[$row['bot_group']] ?? 0) + $row['hits']; }
        echo '<section class="bki-cards">';
        foreach (BotStats::GROUPS as $group => $label) {
            echo '<article class="bki-card"><span class="dashicons dashicons-admin-site-alt3"></span><b>' . esc_html(number_format_i18n($totals[$group])) . '</b><small>' . esc_html($label) . '</small></article>';
        }
        echo '</section><section class="bki-grid">';
        echo '<section class="bki-panel"><div class="bki-panel__head"><h2>Боти</h2></div><p class="bki-hint">Запити сторінок вітрини від відомих ботів. Рахується лише назва бота зі службового заголовка, без даних про людей.</p>';
        if (!$bots) {
            echo '<p class="bki-empty">Поки що немає даних.</p>';
        } else {
            echo '<table class="bki-table"><thead><tr><th>Бот</th><th>Група</th><th>Запити</th><th>Сторінок</th><th>Останній візит</th></tr></thead><tbody>';
            foreach ($bots as $row) {
                echo '<tr><td>' . esc_html($row['bot']) . '</td><td>' . esc_html(BotStats::GROUPS[$row['bot_group']] ?? $row['bot_group']) . '</td><td>' . esc_html(number_format_i18n($row['hits'])) . '</td><td>' . esc_html((string) $row['pages']) . '</td><td>' . esc_html($row['last_day']) . '</td></tr>';
            }
            echo '</tbody></table>';
        }
        echo '</section><div class="bki-stack">';
        foreach (['' => 'Найчастіші сторінки', 'ai-search' => 'Що читає AI-пошук'] as $group => $title) {
            $pages = $this->bots->pages($days, 10, $group);
            echo '<section class="bki-panel"><div class="bki-panel__head"><h2>' . esc_html($title) . '</h2></div>';
            if (!$pages) {
                echo '<p class="bki-empty">Поки що немає даних.</p></section>';
                continue;
            }
            echo '<table class="bki-table"><thead><tr><th>Сторінка</th><th>Запити</th><th>Ботів</th></tr></thead><tbody>';
            foreach ($pages as $page) {
                echo '<tr><td>' . esc_html($page['path']) . '</td><td>' . esc_html(number_format_i18n($page['hits'])) . '</td><td>' . esc_html((string) $page['bots']) . '</td></tr>';
            }
            echo '</tbody></table></section>';
        }
        echo '</div></section>';
    }

    private function renderLive(): void
    {
        $live = $this->live->snapshot();
        echo '<section class="bki-panel bki-live" data-bk-live data-url="' . esc_url(admin_url('admin-ajax.php')) . '" data-nonce="' . esc_attr(wp_create_nonce('bk_insights_live')) . '">'
            . '<div class="bki-live__count"><span class="bki-live__dot" aria-hidden="true"></span><b data-bk-live-total>' . esc_html((string) $live['total']) . '</b><small>зараз на сайті</small></div>'
            . '<ul class="bki-live__pages" data-bk-live-pages>' . $this->livePages($live['pages']) . '</ul>'
            . '<small class="bki-live__note">Відкриті вкладки за останні ' . LiveVisitors::ACTIVE_SECONDS . ' секунд, оновлюється кожні 15 секунд. Боти та виключені IP не рахуються.</small></section>';
        echo "<script>(function(){var box=document.querySelector('[data-bk-live]');if(!box)return;function esc(s){var d=document.createElement('div');d.textContent=s;return d.innerHTML;}"
            . "function load(){if(document.hidden)return;fetch(box.dataset.url+'?action=bk_insights_live&_ajax_nonce='+box.dataset.nonce,{credentials:'same-origin'}).then(function(r){return r.json();}).then(function(r){if(!r.success)return;"
            . "box.querySelector('[data-bk-live-total]').textContent=r.data.total;box.querySelector('[data-bk-live-pages]').innerHTML=r.data.pages.length?r.data.pages.map(function(p){var name=esc(p.label);return '<li>'+(p.url?'<a href=\"'+esc(p.url)+'\" target=\"_blank\" rel=\"noopener\">'+name+'</a>':name)+'<b>'+p.count+'</b></li>';}).join(''):'<li class=\"is-empty\">Зараз нікого немає</li>';}).catch(function(){});}"
            . "setInterval(load,15000);document.addEventListener('visibilitychange',load);})();</script>";
    }

    /** @param list<array{path: string, label: string, url: string, count: int}> $pages */
    private function livePages(array $pages): string
    {
        if (!$pages) {
            return '<li class="is-empty">Зараз нікого немає</li>';
        }
        return implode('', array_map(static fn (array $page): string => '<li>'
            . ($page['url'] ? '<a href="' . esc_url($page['url']) . '" target="_blank" rel="noopener">' . esc_html($page['label']) . '</a>' : esc_html($page['label']))
            . '<b>' . (int) $page['count'] . '</b></li>', $pages));
    }

    /** @param array<string, array{views: int, cart: int}> $series */
    private function renderChart(array $series): void
    {
        $max = max([1, ...array_column($series, 'views')]);
        $width = 100 / max(1, count($series));
        echo '<section class="bki-panel"><div class="bki-panel__head"><h2>Перегляди по днях</h2><span class="bki-legend"><i class="v"></i>перегляди <i class="c"></i>кошик</span></div><svg class="bki-chart" viewBox="0 0 100 40" preserveAspectRatio="none" role="img" aria-label="Перегляди по днях">';
        $index = 0;
        foreach ($series as $day => $row) {
            $height = $row['views'] / $max * 38;
            $cart = min($height, $row['cart'] / $max * 38);
            $x = $index * $width + $width * 0.15;
            printf('<rect class="v" x="%.3f" y="%.3f" width="%.3f" height="%.3f"><title>%s: %d переглядів, %d у кошик</title></rect>', $x, 40 - $height, $width * 0.7, $height, esc_html(wp_date('j M', strtotime($day))), $row['views'], $row['cart']);
            if ($cart > 0) {
                printf('<rect class="c" x="%.3f" y="%.3f" width="%.3f" height="%.3f"/>', $x, 40 - $cart, $width * 0.7, $cart);
            }
            $index++;
        }
        echo '</svg><div class="bki-axis"><span>' . esc_html(wp_date('j M', strtotime((string) array_key_first($series)))) . '</span><span>сьогодні</span></div></section>';
    }

    /** @param list<array<string, float|int>> $rows */
    private function renderProducts(string $title, string $hint, array $rows, string $metric = 'score'): void
    {
        echo '<section class="bki-panel"><div class="bki-panel__head"><h2>' . esc_html($title) . '</h2></div><p class="bki-hint">' . esc_html($hint) . '</p>';
        if (!$rows) {
            echo '<p class="bki-empty">Ще немає даних.</p></section>';
            return;
        }
        $full = $metric === 'score';
        echo '<table class="bki-table"><thead><tr><th>Товар</th>' . ($full ? '<th>Бал</th><th>Перегл.</th><th>Прямі</th><th>Пошук</th><th>Кошик</th><th>Оформл.</th><th>Оплач.</th>' : '<th>' . esc_html($title) . '</th>') . '</tr></thead><tbody>';
        foreach ($rows as $row) {
            $id = (int) $row['id'];
            $image = get_the_post_thumbnail_url($id, 'thumbnail');
            echo '<tr><td class="bki-product">' . ($image ? '<img src="' . esc_url($image) . '" alt="" width="36" height="36">' : '<span class="bki-thumb"></span>')
                . '<a href="' . esc_url((string) get_edit_post_link($id)) . '">' . esc_html(get_the_title($id)) . '</a></td>';
            if ($full) {
                echo '<td><b>' . esc_html(number_format_i18n((float) $row['score'], 1)) . '</b></td>';
                foreach (StatsRepository::FIELDS as $field) {
                    echo '<td>' . esc_html(number_format_i18n((int) $row[$field])) . '</td>';
                }
            } else {
                echo '<td><b>' . esc_html(number_format_i18n((int) $row[$metric])) . '</b></td>';
            }
            echo '</tr>';
        }
        echo '</tbody></table></section>';
    }

    /** @param list<array{query: string, searches: int, clicks: int, results: int}> $rows */
    private function renderSearches(string $title, array $rows, bool $missing): void
    {
        echo '<section class="bki-panel"><div class="bki-panel__head"><h2>' . esc_html($title) . '</h2></div>';
        if (!$rows) {
            echo '<p class="bki-empty">' . ($missing ? 'Усі запити знаходять товари.' : 'Ще немає даних.') . '</p></section>';
            return;
        }
        echo '<ul class="bki-queries">';
        foreach ($rows as $row) {
            echo '<li class="' . ($missing ? 'is-missing' : '') . '"><span>' . esc_html($row['query']) . '</span><small>' . esc_html(sprintf('%d пошуків · %d переходів', $row['searches'], $row['clicks'])) . '</small></li>';
        }
        echo '</ul></section>';
    }

    private function renderSettings(): void
    {
        $settings = $this->settings->get();
        $ip = $this->visitorIp();
        if (isset($_GET['saved'])) {
            echo '<div class="bki-note bki-note--ok">Налаштування збережено.</div>';
        }
        if (!empty($_GET['invalid'])) {
            echo '<div class="bki-note bki-note--warn">Не збережено некоректні адреси: ' . esc_html(sanitize_text_field(wp_unslash((string) $_GET['invalid']))) . '</div>';
        }
        if (($_GET['purge'] ?? '') === 'done') {
            echo '<div class="bki-note bki-note--ok">Усю статистику видалено.</div>';
        } elseif (($_GET['purge'] ?? '') === 'confirm') {
            echo '<div class="bki-note bki-note--warn">Щоб видалити статистику, введіть слово ВИДАЛИТИ.</div>';
        }
        $action = esc_url(admin_url('admin-post.php'));
        echo '<form class="bki-panel bki-form" method="post" action="' . $action . '"><input type="hidden" name="action" value="bk_insights_save">';
        wp_nonce_field('bk_insights_save');
        echo '<div class="bki-panel__head"><h2>Збір статистики</h2></div>';
        echo '<label class="bki-switch"><input type="checkbox" name="enabled" value="1" ' . checked($settings['enabled'], true, false) . '><span></span>Рахувати перегляди, пошук, кошик, оформлення та оплати</label>';
        echo '<label class="bki-field"><b>Період популярності</b><select name="window_days">';
        foreach (Settings::WINDOWS as $window) {
            echo '<option value="' . $window . '" ' . selected($settings['window_days'], $window, false) . '>' . esc_html($window . ' днів') . '</option>';
        }
        echo '</select><small>Скільки останніх днів враховують «популярні» списки на вітрині.</small></label>';
        echo '<label class="bki-field"><b>Виключені IP-адреси</b><textarea name="excluded_ips" rows="7" spellcheck="false" placeholder="203.0.113.7&#10;198.51.100.0/24&#10;2001:db8::/32">' . esc_textarea(implode("\n", $settings['excluded_ips'])) . '</textarea>'
            . '<small>Одна адреса або діапазон (CIDR) на рядок. Візити з цих адрес не рахуються: ні перегляди, ні замовлення.</small></label>';
        if ($ip !== '') {
            echo '<p class="bki-myip">Ваша поточна IP-адреса: <code>' . esc_html($ip) . '</code> <button type="button" class="button" data-bk-add-ip="' . esc_attr($ip) . '">Додати до виключених</button>'
                . ($this->settings->excluded($ip) ? ' <span class="bki-badge">уже виключена</span>' : '') . '</p>';
        }
        echo '<p class="bki-hint">Боти, пошукові роботи та AI-сканери вже не потрапляють у статистику; їх окремий облік — наступний етап.</p>';
        echo '<p><button class="button button-primary button-hero">Зберегти</button></p></form>';
        echo '<form class="bki-panel bki-danger" method="post" action="' . $action . '"><input type="hidden" name="action" value="bk_insights_purge">';
        wp_nonce_field('bk_insights_purge');
        echo '<div class="bki-panel__head"><h2>Видалити всю статистику</h2></div><p class="bki-hint">Зробіть це перед запуском магазину, щоб тестові візити не впливали на «популярне». Дію не можна скасувати.</p>'
            . '<label class="bki-field"><b>Введіть ВИДАЛИТИ</b><input type="text" name="confirm" autocomplete="off"></label><p><button class="button bki-button-danger">Видалити статистику</button></p></form>';
        echo "<script>document.querySelector('[data-bk-add-ip]')?.addEventListener('click',function(){var t=document.querySelector('textarea[name=excluded_ips]');var ip=this.dataset.bkAddIp;if(!t.value.split(/\\s+/).includes(ip)){t.value=(t.value.trim()?t.value.trim()+'\\n':'')+ip;}t.focus();});</script>";
    }

    private function visitorIp(): string
    {
        $ip = (string) ($_SERVER['REMOTE_ADDR'] ?? '');
        return filter_var($ip, FILTER_VALIDATE_IP) ? $ip : '';
    }

    private function authorize(string $action): void
    {
        if (!current_user_can(self::CAPABILITY)) {
            wp_die('Недостатньо прав.', '', ['response' => 403]);
        }
        check_admin_referer($action);
    }

    /** @param array<string, int|string> $args */
    private function back(string $tab, array $args): never
    {
        wp_safe_redirect(add_query_arg(['page' => self::SLUG, 'tab' => $tab] + $args, admin_url('admin.php')));
        exit;
    }

    private function styles(): void
    {
        echo '<style>
.bk-insights{--bki-navy:#17405e;--bki-ice:#e0f2fe;--bki-red:#dc2626;--bki-line:#e5e7eb;--bki-muted:#64748b;max-width:1280px}
.bki-head{display:flex;justify-content:space-between;align-items:flex-end;gap:24px;flex-wrap:wrap;margin:12px 0 20px}
.bki-head h1{font-size:28px;font-weight:700;color:var(--bki-navy);padding:0;margin:0 0 4px}.bki-head p{margin:0;color:var(--bki-muted)}
.bki-tabs,.bki-period{display:inline-flex;background:#fff;border:1px solid var(--bki-line);border-radius:999px;padding:4px;gap:4px}
.bki-tabs a,.bki-period a{padding:7px 16px;border-radius:999px;text-decoration:none;color:var(--bki-navy);font-weight:500}
.bki-tabs a.is-active,.bki-period a.is-active{background:var(--bki-navy);color:#fff}.bki-period{margin-bottom:16px}
.bki-cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px;margin-bottom:16px}
.bki-card{background:#fff;border:1px solid var(--bki-line);border-radius:14px;padding:16px 18px;display:flex;flex-direction:column;gap:4px;box-shadow:0 1px 2px #0000000a}
.bki-card .dashicons{color:var(--bki-red);background:#fee2e2;border-radius:10px;padding:7px;width:20px;height:20px;font-size:20px;margin-bottom:6px}
.bki-card b{font-size:26px;color:var(--bki-navy);line-height:1.1}.bki-card small{color:var(--bki-muted)}
.bki-panel{background:#fff;border:1px solid var(--bki-line);border-radius:14px;padding:18px 20px;margin-bottom:16px;box-shadow:0 1px 2px #0000000a}
.bki-panel__head{display:flex;justify-content:space-between;align-items:center;gap:12px}.bki-panel h2{font-size:16px;margin:0;color:var(--bki-navy)}
.bki-hint{color:var(--bki-muted);margin:6px 0 12px}.bki-empty{color:var(--bki-muted);margin:12px 0 0}
.bki-grid{display:grid;grid-template-columns:2fr 1fr;gap:16px}.bki-grid--three{grid-template-columns:repeat(3,1fr)}.bki-grid .bki-panel{margin:0}.bki-stack{display:flex;flex-direction:column;gap:16px}
.bki-grid+.bki-grid{margin-top:16px}
.bki-chart{width:100%;height:180px;margin-top:12px}.bki-chart rect.v,.bki-legend .v{fill:var(--bki-ice);background:var(--bki-ice)}.bki-chart rect.v:hover{fill:#bae6fd}.bki-chart rect.c,.bki-legend .c{fill:var(--bki-red);background:var(--bki-red)}
.bki-legend{color:var(--bki-muted);display:flex;align-items:center;gap:6px}.bki-legend i{display:inline-block;width:10px;height:10px;border-radius:3px;margin-left:8px}
.bki-axis{display:flex;justify-content:space-between;color:var(--bki-muted);font-size:12px}
.bki-table{width:100%;border-collapse:collapse}.bki-table th{text-align:left;font-weight:500;color:var(--bki-muted);font-size:12px;border-bottom:1px solid var(--bki-line);padding:8px 6px}
.bki-table td{padding:8px 6px;border-bottom:1px solid #f1f5f9}.bki-table tr:last-child td{border:0}.bki-table td b{color:var(--bki-navy)}
.bki-product{display:flex;align-items:center;gap:10px}.bki-product img,.bki-thumb{width:36px;height:36px;border-radius:8px;object-fit:contain;background:#f8fafc;flex:none}.bki-product a{text-decoration:none;color:var(--bki-navy);font-weight:500}
.bki-queries{margin:10px 0 0;padding:0;list-style:none;display:flex;flex-direction:column;gap:6px}.bki-queries li{display:flex;justify-content:space-between;gap:12px;padding:8px 12px;border-radius:10px;background:#f8fafc}
.bki-queries li.is-missing{background:#fef2f2}.bki-queries small{color:var(--bki-muted);white-space:nowrap}
.bki-form,.bki-danger{max-width:760px}.bki-field{display:flex;flex-direction:column;gap:6px;margin:18px 0}.bki-field small{color:var(--bki-muted)}
.bki-field textarea,.bki-field select,.bki-field input{max-width:100%;border-radius:10px;border-color:#cbd5e1;padding:8px 12px}.bki-field textarea{font-family:ui-monospace,monospace}
.bki-switch{display:flex;align-items:center;gap:12px;margin:16px 0;font-weight:500;cursor:pointer}.bki-switch input{position:absolute;opacity:0}
.bki-switch span{width:44px;height:24px;border-radius:999px;background:#cbd5e1;position:relative;transition:.2s;flex:none}.bki-switch span:after{content:"";position:absolute;top:3px;left:3px;width:18px;height:18px;border-radius:50%;background:#fff;transition:.2s}
.bki-switch input:checked+span{background:var(--bki-navy)}.bki-switch input:checked+span:after{left:23px}.bki-switch input:focus-visible+span{outline:2px solid var(--bki-red);outline-offset:2px}
.bki-myip{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.bki-badge{background:var(--bki-ice);color:var(--bki-navy);border-radius:999px;padding:2px 10px;font-size:12px}
.bki-danger{border-color:#fecaca}.bki-danger h2{color:var(--bki-red)}.bki-button-danger{color:#fff!important;background:var(--bki-red)!important;border-color:var(--bki-red)!important}
.bki-note{border-radius:12px;padding:12px 16px;margin-bottom:16px;background:var(--bki-ice);color:var(--bki-navy)}.bki-note--warn{background:#fef3c7;color:#78350f}.bki-note--ok{background:#dcfce7;color:#14532d}
.bki-live{display:grid;grid-template-columns:auto 1fr;gap:12px 28px;align-items:center}.bki-live__count{display:flex;align-items:center;gap:10px}
.bki-live__count b{font-size:40px;line-height:1;color:var(--bki-navy)}.bki-live__count small{color:var(--bki-muted);max-width:70px}
.bki-live__dot{width:12px;height:12px;border-radius:50%;background:#16a34a;box-shadow:0 0 0 0 #16a34a80;animation:bki-pulse 2s infinite}
@keyframes bki-pulse{70%{box-shadow:0 0 0 10px #16a34a00}100%{box-shadow:0 0 0 0 #16a34a00}}@media(prefers-reduced-motion:reduce){.bki-live__dot{animation:none}}
.bki-live__pages{margin:0;padding:0;list-style:none;display:flex;flex-wrap:wrap;gap:8px}.bki-live__pages li{display:flex;align-items:center;gap:8px;background:#f8fafc;border-radius:999px;padding:6px 8px 6px 14px}
.bki-live__pages a{color:var(--bki-navy);text-decoration:none;font-weight:500}.bki-live__pages li b{background:var(--bki-navy);color:#fff;border-radius:999px;min-width:22px;text-align:center;padding:1px 6px;font-size:12px}
.bki-live__pages li.is-empty{color:var(--bki-muted);padding-right:14px}.bki-live__note{grid-column:1/-1;color:var(--bki-muted)}
@media(max-width:1100px){.bki-grid,.bki-grid--three{grid-template-columns:1fr}}
</style>';
    }
}
