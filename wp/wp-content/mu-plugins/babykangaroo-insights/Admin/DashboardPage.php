<?php
declare(strict_types=1);
namespace BabyKangaroo\Insights\Admin;

use BabyKangaroo\Insights\Filters;
use BabyKangaroo\Insights\LiveVisitors;
use BabyKangaroo\Insights\Sources;

defined('ABSPATH') || exit;

/** Overview: live visitors, headline numbers against the previous period, daily visits by source group, top lists. */
final class DashboardPage implements Page
{
    public function __construct(private readonly Services $s) {}

    public function slug(): string { return 'bk-insights'; }
    public function title(): string { return 'Огляд'; }

    public function render(Filters $filters): void
    {
        Ui::open($this->slug(), 'Огляд', 'Звідки приходять покупці, хто з AI та пошукових систем читає сайт і що з цього стає замовленнями.');
        if (!$this->s->settings->get()['enabled']) {
            echo '<div class="bki-note bki-note--warn">Збір статистики вимкнено в налаштуваннях.</div>';
        }
        $this->live();
        Ui::filters($this->slug(), $filters, [], false);
        $previous = $filters->previous();
        $now = $this->numbers($filters);
        $before = $this->numbers($previous);
        Ui::cards([
            ['label' => 'Візити людей', 'value' => $now['visits'], 'previous' => $before['visits'], 'icon' => 'groups'],
            ['label' => 'З AI-асистентів', 'value' => $now['ai'], 'previous' => $before['ai'], 'icon' => 'superhero', 'tone' => 'ai', 'hint' => 'Люди, що перейшли з ChatGPT, Perplexity, Gemini, Copilot, Claude…'],
            ['label' => 'З пошуку', 'value' => $now['search'], 'previous' => $before['search'], 'icon' => 'search'],
            ['label' => 'Із соцмереж і месенджерів', 'value' => $now['social'], 'previous' => $before['social'], 'icon' => 'share'],
            ['label' => 'Додано в кошик', 'value' => $now['carts'], 'previous' => $before['carts'], 'icon' => 'cart'],
            ['label' => 'Замовлення', 'value' => $now['orders'], 'previous' => $before['orders'], 'icon' => 'clipboard', 'tone' => 'ok'],
            ['label' => 'Виручка', 'value' => $now['revenue'], 'previous' => $before['revenue'], 'icon' => 'money-alt', 'format' => 'money', 'tone' => 'ok'],
            ['label' => 'Запити AI-ботів', 'value' => $now['aiBots'], 'previous' => $before['aiBots'], 'icon' => 'admin-site-alt3', 'tone' => 'ai', 'hint' => 'Підтверджені й непідтверджені запити AI-пошуку та AI-навчання (без підробок)'],
            ['label' => 'Підроблені боти', 'value' => $now['spoofed'], 'previous' => $before['spoofed'], 'icon' => 'warning', 'tone' => 'warn'],
            ['label' => 'Заблоковані атаки', 'value' => $now['probes'], 'previous' => $before['probes'], 'icon' => 'shield', 'tone' => 'warn'],
        ]);
        Ui::chart('Візити людей за днями та джерелами', $this->s->traffic->daily('human', $filters), Sources::GROUPS);
        echo '<div class="bki-grid"><div>';
        $orders = $this->s->orders->totalsBy($filters, 'source');
        $rows = array_map(static fn (array $row): array => $row + ['orders' => $orders[$row['key']]['orders'] ?? 0, 'revenue' => $orders[$row['key']]['revenue'] ?? 0], array_slice($this->s->traffic->humans($filters, 'source'), 0, 10));
        $rows = array_map(static fn (array $row): array => ['source' => $row['key']] + $row, $rows);
        Ui::table('Найкращі джерела', ['source' => ['label' => 'Джерело', 'type' => 'source'], 'group' => ['label' => 'Група', 'type' => 'group'], 'hits' => ['label' => 'Візити', 'type' => 'int'], 'carts' => ['label' => 'У кошик', 'type' => 'int'], 'orders' => ['label' => 'Замовлення', 'type' => 'int'], 'revenue' => ['label' => 'Виручка', 'type' => 'money']], $rows);
        echo '<a class="bki-more" href="' . esc_url(Ui::url('bk-insights-sources', $filters->args())) . '">Усі джерела →</a></div><div class="bki-stack">';
        $this->groups($filters, $now['visits']);
        $bots = array_slice(array_values(array_filter($this->s->traffic->bots($filters), static fn (array $row): bool => $row['status'] !== 'spoofed')), 0, 6);
        Ui::table('Боти, що читають сайт', ['bot' => ['label' => 'Бот'], 'status' => ['label' => 'Перевірка', 'type' => 'status'], 'hits' => ['label' => 'Запити', 'type' => 'int']], $bots);
        echo '</div></div>';
        $pages = array_map(static fn (array $row): array => ['path' => $row['key']] + $row, array_slice($this->s->traffic->humans($filters, 'landing'), 0, 8));
        Ui::table('Сторінки входу', ['path' => ['label' => 'Сторінка', 'type' => 'path'], 'hits' => ['label' => 'Візити', 'type' => 'int'], 'carts' => ['label' => 'У кошик', 'type' => 'int'], 'sources' => ['label' => 'Джерел', 'type' => 'int']], $pages);
        Ui::close();
    }

    /** @return array<string, float|int> */
    private function numbers(Filters $filters): array
    {
        $groups = $this->s->traffic->split('human', $filters, 'grp');
        $botGroups = $this->s->traffic->split('bot', $filters, 'grp');
        $statuses = $this->s->traffic->split('bot', $filters, 'status');
        $orders = $this->s->orders->totalsBy($filters, 'group');
        $ai = $this->s->traffic->totals('bot', $filters, " AND grp IN ('ai-search', 'ai-training') AND status <> 'spoofed'");
        return [
            'visits' => array_sum($groups), 'ai' => $groups['ai'] ?? 0, 'search' => $groups['search'] ?? 0,
            'social' => ($groups['social'] ?? 0) + ($groups['messenger'] ?? 0),
            'carts' => $this->s->traffic->totals('human', $filters)['carts'],
            'orders' => array_sum(array_column($orders, 'orders')), 'revenue' => array_sum(array_column($orders, 'revenue')),
            'aiBots' => $ai['hits'], 'spoofed' => $statuses['spoofed'] ?? 0, 'probes' => array_sum($this->s->probes->byPattern($filters)),
            'bots' => array_sum($botGroups),
        ];
    }

    private function groups(Filters $filters, int $total): void
    {
        $groups = $this->s->traffic->split('human', $filters, 'grp');
        echo '<section class="bki-panel"><div class="bki-panel__head"><h2>Групи джерел</h2></div>';
        if (!$groups) {
            echo '<p class="bki-empty">За цей період ще немає даних.</p></section>';
            return;
        }
        echo '<div class="bki-groups">';
        foreach ($groups as $group => $hits) {
            $share = Ui::share($hits, $total);
            echo '<div><a href="' . esc_url(Ui::url('bk-insights-sources', $filters->args(['group' => $group]))) . '">' . Ui::groupBadge($group) . '</a><span class="bki-bar"><i style="width:' . esc_attr((string) $share) . '%;background:' . esc_attr(Sources::colour($group)) . '"></i></span><em>' . esc_html(number_format_i18n($hits)) . '</em></div>';
        }
        echo '</div></section>';
    }

    private function live(): void
    {
        $live = $this->s->live->snapshot();
        $pages = $live['pages'] ? implode('', array_map(static fn (array $page): string => '<li>' . ($page['url'] ? '<a href="' . esc_url($page['url']) . '" target="_blank" rel="noopener">' . esc_html($page['label']) . '</a>' : esc_html($page['label'])) . '<b>' . (int) $page['count'] . '</b></li>', $live['pages'])) : '<li class="is-empty">Зараз нікого немає</li>';
        echo '<section class="bki-panel bki-live" data-bk-live data-url="' . esc_url(admin_url('admin-ajax.php')) . '" data-nonce="' . esc_attr(wp_create_nonce('bk_insights_live')) . '">'
            . '<div class="bki-live__count"><span class="bki-live__dot" aria-hidden="true"></span><b data-bk-live-total>' . esc_html((string) $live['total']) . '</b><small>зараз на сайті</small></div>'
            . '<ul class="bki-live__pages" data-bk-live-pages>' . $pages . '</ul>'
            . '<small class="bki-live__note">Відкриті вкладки за останні ' . LiveVisitors::ACTIVE_SECONDS . ' секунд, оновлюється кожні 15 секунд. Боти та виключені IP не рахуються.</small></section>';
        echo "<script>(function(){var box=document.querySelector('[data-bk-live]');if(!box)return;function esc(s){var d=document.createElement('div');d.textContent=s;return d.innerHTML;}"
            . "function load(){if(document.hidden)return;fetch(box.dataset.url+'?action=bk_insights_live&_ajax_nonce='+box.dataset.nonce,{credentials:'same-origin'}).then(function(r){return r.json();}).then(function(r){if(!r.success)return;"
            . "box.querySelector('[data-bk-live-total]').textContent=r.data.total;box.querySelector('[data-bk-live-pages]').innerHTML=r.data.pages.length?r.data.pages.map(function(p){var name=esc(p.label);return '<li>'+(p.url?'<a href=\"'+esc(p.url)+'\" target=\"_blank\" rel=\"noopener\">'+name+'</a>':name)+'<b>'+p.count+'</b></li>';}).join(''):'<li class=\"is-empty\">Зараз нікого немає</li>';}).catch(function(){});}"
            . "setInterval(load,15000);document.addEventListener('visibilitychange',load);})();</script>";
    }

    public function report(Filters $filters): ?array { return null; }
}
