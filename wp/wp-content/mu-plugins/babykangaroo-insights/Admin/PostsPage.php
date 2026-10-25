<?php
declare(strict_types=1);
namespace BabyKangaroo\Insights\Admin;

use BabyKangaroo\Insights\Filters;
use BabyKangaroo\Insights\OrderAttribution;
use BabyKangaroo\Insights\Sources;

defined('ABSPATH') || exit;

/**
 * Funnel per post, story or ad (owner request 2026-10-25): visits → add-to-carts → orders → paid → revenue for every
 * source × campaign × utm_content. Visits and carts come from the traffic counters, orders from the source saved on
 * the order; «paid» is WooCommerce's paid state (card payment, or cash on delivery once Nova Poshta hands it over).
 */
final class PostsPage implements Page
{
    public function __construct(private readonly Services $s) {}

    public function slug(): string { return 'bk-insights-posts'; }
    public function title(): string { return 'Пости й оголошення'; }

    public function render(Filters $filters): void
    {
        Ui::open($this->slug(), 'Пости й оголошення', 'Який пост, сторіс чи оголошення привів відвідувачів, кошики, замовлення й оплати. Пост визначається міткою utm_content у посиланні (див. «UTM-посилання» та «Instagram /ig»).');
        Ui::filters($this->slug(), $filters, $this->fields($filters));
        $report = $this->report($filters);
        $rows = $report['rows'];
        $tagged = array_filter($rows, static fn (array $row): bool => $row['content'] !== '(без мітки поста)');
        $sum = static fn (array $list, string $key): float => array_sum(array_column($list, $key));
        Ui::cards([
            ['label' => 'Візити з міткою поста', 'value' => (int) $sum($tagged, 'hits'), 'icon' => 'groups'],
            ['label' => 'Додано в кошик', 'value' => (int) $sum($tagged, 'carts'), 'icon' => 'cart'],
            ['label' => 'Замовлення', 'value' => (int) $sum($tagged, 'orders'), 'icon' => 'clipboard', 'tone' => 'ok'],
            ['label' => 'Оплачено', 'value' => (int) $sum($tagged, 'paid'), 'icon' => 'yes-alt', 'tone' => 'ok'],
            ['label' => 'Оплачена виручка', 'value' => $sum($tagged, 'paidRevenue'), 'icon' => 'money-alt', 'format' => 'money', 'tone' => 'ok'],
            ['label' => 'Постів і варіантів', 'value' => count($tagged), 'icon' => 'format-image'],
        ]);
        Ui::table('Воронка за постами', $report['columns'], $rows, 'Рядок = джерело + кампанія + пост (utm_content). «Оплачено» — замовлення, оплачені карткою або отримані й оплачені при доставці. Візити без мітки поста зібрані в «(без мітки поста)».');
        Ui::close();
    }

    /** @return array<string, array<string, string>|string> */
    private function fields(Filters $filters): array
    {
        $sources = [];
        foreach ($this->s->traffic->values('human', $filters, 'source') as $source) { $sources[$source] = Sources::source($source); }
        $campaigns = $this->s->traffic->values('human', $filters, 'campaign');
        $contents = $this->s->traffic->values('human', $filters, 'content');
        return ['source' => $sources, 'campaign' => array_combine($campaigns, $campaigns) ?: [], 'content' => array_combine($contents, $contents) ?: [], 'device' => Sources::DEVICES];
    }

    public function report(Filters $filters): ?array
    {
        $orders = $this->s->orders->totalsBy($filters, 'post');
        $rows = [];
        foreach ($this->s->traffic->posts($filters) as $row) {
            $key = OrderAttribution::postKey($row['source'], $row['campaign'], $row['content']);
            $order = $orders[$key] ?? ['orders' => 0, 'revenue' => 0.0, 'paid' => 0, 'paidRevenue' => 0.0];
            unset($orders[$key]);
            $rows[] = $this->row($row['source'], $row['group'], $row['campaign'], $row['content'], $row['hits'], $row['carts'], $order);
        }
        // Orders whose visit row is outside the range (visited earlier, ordered now) still belong to their post.
        foreach ($orders as $key => $order) {
            [$source, $campaign, $content] = array_pad(explode('|', $key, 3), 3, '');
            $rows[] = $this->row($source, '', $campaign, $content, 0, 0, $order);
        }
        return ['name' => 'posts', 'rows' => $rows, 'columns' => [
            'content' => ['label' => 'Пост / варіант'], 'source' => ['label' => 'Джерело', 'type' => 'source'], 'campaign' => ['label' => 'Кампанія'],
            'hits' => ['label' => 'Візити', 'type' => 'int', 'total' => true], 'carts' => ['label' => 'У кошик', 'type' => 'int', 'total' => true],
            'cartRate' => ['label' => 'Конв. в кошик', 'type' => 'pct'], 'orders' => ['label' => 'Замовлення', 'type' => 'int', 'total' => true],
            'orderRate' => ['label' => 'Конв. в замовл.', 'type' => 'pct'], 'paid' => ['label' => 'Оплачено', 'type' => 'int', 'total' => true],
            'revenue' => ['label' => 'Виручка', 'type' => 'money', 'total' => true], 'paidRevenue' => ['label' => 'Оплачена виручка', 'type' => 'money', 'total' => true],
        ]];
    }

    /** @param array{orders: int, revenue: float, paid: int, paidRevenue: float} $order */
    private function row(string $source, string $group, string $campaign, string $content, int $hits, int $carts, array $order): array
    {
        return [
            'content' => $content === '' ? '(без мітки поста)' : $content, 'source' => $source, 'group' => $group,
            'campaign' => $campaign === '' ? '—' : $campaign, 'hits' => $hits, 'carts' => $carts, 'cartRate' => Ui::share($carts, $hits),
            'orders' => $order['orders'], 'orderRate' => Ui::share($order['orders'], $hits), 'paid' => $order['paid'],
            'revenue' => $order['revenue'], 'paidRevenue' => $order['paidRevenue'],
        ];
    }
}
