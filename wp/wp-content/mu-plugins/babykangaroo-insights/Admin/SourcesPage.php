<?php
declare(strict_types=1);
namespace BabyKangaroo\Insights\Admin;

use BabyKangaroo\Insights\Filters;
use BabyKangaroo\Insights\Sources;
use BabyKangaroo\Insights\TrafficRepository;

defined('ABSPATH') || exit;

/** Human visits by source, group, campaign, landing page, device or day, joined with add-to-carts, orders and revenue. */
final class SourcesPage implements Page
{
    public function __construct(private readonly Services $s) {}

    public function slug(): string { return 'bk-insights-sources'; }
    public function title(): string { return 'Джерела трафіку'; }

    public function render(Filters $filters): void
    {
        Ui::open($this->slug(), 'Джерела трафіку', 'Кожен візит людини: з якої групи й джерела (Google, Instagram, ChatGPT…), з якою кампанією, на яку сторінку і що з цього вийшло.');
        Ui::filters($this->slug(), $filters, $this->fields($filters));
        $totals = $this->s->traffic->totals('human', $filters);
        $orders = $this->s->orders->totalsBy($filters, 'source');
        $orderCount = array_sum(array_column($orders, 'orders'));
        Ui::cards([
            ['label' => 'Візити', 'value' => $totals['hits'], 'icon' => 'groups'],
            ['label' => 'Додано в кошик', 'value' => $totals['carts'], 'icon' => 'cart'],
            ['label' => 'Конверсія в кошик', 'value' => Ui::share($totals['carts'], $totals['hits']), 'icon' => 'chart-line', 'format' => 'pct'],
            ['label' => 'Замовлення', 'value' => $orderCount, 'icon' => 'clipboard', 'tone' => 'ok'],
            ['label' => 'Виручка', 'value' => array_sum(array_column($orders, 'revenue')), 'icon' => 'money-alt', 'format' => 'money', 'tone' => 'ok'],
            ['label' => 'Конверсія в замовлення', 'value' => Ui::share($orderCount, $totals['hits']), 'icon' => 'yes-alt', 'format' => 'pct'],
        ]);
        Ui::chart('Візити за днями', $this->s->traffic->daily('human', $filters), Sources::GROUPS);
        $report = $this->report($filters);
        $by = $this->by($filters);
        Ui::table('Візити за: ' . mb_strtolower(TrafficRepository::BY[$by]), $report['columns'], $report['rows'], 'Натисніть заголовок стовпця, щоб відсортувати. Замовлення й виручка — за джерелом, збереженим у кошику покупця.');
        $this->explain();
        Ui::close();
    }

    private function by(Filters $filters): string
    {
        return isset(TrafficRepository::BY[$filters->get('by')]) ? $filters->get('by') : 'source';
    }

    /** @return array<string, array<string, string>|string> */
    private function fields(Filters $filters): array
    {
        $groups = array_map(static fn (array $group): string => $group[0], Sources::GROUPS);
        $sources = [];
        foreach ($this->s->traffic->values('human', $filters, 'source') as $source) { $sources[$source] = Sources::source($source); }
        $campaigns = array_combine($this->s->traffic->values('human', $filters, 'campaign'), $this->s->traffic->values('human', $filters, 'campaign')) ?: [];
        return ['by' => TrafficRepository::BY, 'group' => $groups, 'source' => $sources, 'campaign' => $campaigns, 'device' => Sources::DEVICES, 'landing' => 'text'];
    }

    public function report(Filters $filters): ?array
    {
        $by = $this->by($filters);
        $field = ['source' => 'source', 'group' => 'group', 'campaign' => 'campaign', 'content' => 'content', 'landing' => 'landing', 'device' => 'device', 'day' => 'day'][$by];
        $orders = $this->s->orders->totalsBy($filters, $field);
        $rows = $this->s->traffic->humans($filters, $by);
        $total = array_sum(array_column($rows, 'hits'));
        $first = match ($by) {
            'source' => ['source' => ['label' => 'Джерело', 'type' => 'source'], 'group' => ['label' => 'Група', 'type' => 'group']],
            'group' => ['group' => ['label' => 'Група', 'type' => 'group'], 'sources' => ['label' => 'Джерел', 'type' => 'int']],
            'campaign' => ['campaign' => ['label' => 'Кампанія'], 'source' => ['label' => 'Джерело', 'type' => 'source']],
            'content' => ['content' => ['label' => 'Пост / варіант'], 'source' => ['label' => 'Джерело', 'type' => 'source']],
            'landing' => ['landing' => ['label' => 'Сторінка входу', 'type' => 'path'], 'sources' => ['label' => 'Джерел', 'type' => 'int']],
            'device' => ['device' => ['label' => 'Пристрій', 'type' => 'device']],
            default => ['day' => ['label' => 'День', 'type' => 'date']],
        };
        $out = [];
        foreach ($rows as $row) {
            $key = $row['key'];
            $order = $orders[$key] ?? ['orders' => 0, 'revenue' => 0.0];
            $out[] = [
                $by => $key === '' && $by === 'campaign' ? '(без кампанії)' : ($key === '' && $by === 'content' ? '(без мітки поста)' : $key), 'group' => $by === 'group' ? $key : $row['group'],
                'source' => $by === 'source' ? $key : $row['source'], 'sources' => $row['sources'],
                'hits' => $row['hits'], 'share' => Ui::share($row['hits'], $total), 'mobile' => Ui::share($row['mobile'], $row['hits']),
                'carts' => $row['carts'], 'cartRate' => Ui::share($row['carts'], $row['hits']),
                'orders' => $order['orders'], 'revenue' => $order['revenue'], 'orderRate' => Ui::share($order['orders'], $row['hits']),
                'aov' => $order['orders'] ? $order['revenue'] / $order['orders'] : 0,
            ];
        }
        return ['name' => 'sources-' . $by, 'rows' => $out, 'columns' => $first + [
            'hits' => ['label' => 'Візити', 'type' => 'int', 'total' => true], 'share' => ['label' => 'Частка', 'type' => 'share'],
            'mobile' => ['label' => 'Мобільні', 'type' => 'pct'], 'carts' => ['label' => 'У кошик', 'type' => 'int', 'total' => true],
            'cartRate' => ['label' => 'Конв. в кошик', 'type' => 'pct'], 'orders' => ['label' => 'Замовлення', 'type' => 'int', 'total' => true],
            'revenue' => ['label' => 'Виручка', 'type' => 'money', 'total' => true], 'orderRate' => ['label' => 'Конв. в замовл.', 'type' => 'pct'],
            'aov' => ['label' => 'Сер. чек', 'type' => 'money'],
        ]];
    }

    private function explain(): void
    {
        echo '<section class="bki-panel"><div class="bki-panel__head"><h2>Як визначається джерело</h2></div><ul class="bki-legend-list">';
        $notes = [
            'ai' => 'Переходи з ChatGPT (також utm_source=chatgpt.com), Perplexity, Gemini, Copilot, Claude, DeepSeek, Grok.',
            'search' => 'Google, Bing, DuckDuckGo, Yahoo, Ecosia, Brave, META.ua та інші пошукові системи (органіка).',
            'social' => 'Instagram (і його вбудований браузер), Facebook, Threads, TikTok, YouTube, Pinterest, X, LinkedIn, Reddit.',
            'messenger' => 'Telegram, Viber, WhatsApp.',
            'shopping' => 'Google з автоміткою srsltid (місце показу не підтверджене; не обов’язково Google Покупки), Hotline, Prom, Rozetka, OLX.',
            'ads' => 'Платна реклама: gclid або utm_medium=cpc/paid.',
            'campaign' => 'Посилання з UTM-мітками невідомого джерела (див. «UTM-посилання»).',
            'referral' => 'Інші сайти — показується домен.',
            'direct' => 'Без реферера: закладки, введена адреса, деякі застосунки.',
        ];
        foreach ($notes as $group => $note) { echo '<li>' . Ui::groupBadge($group) . '<small>' . esc_html($note) . '</small></li>'; }
        echo '</ul></section>';
    }
}
