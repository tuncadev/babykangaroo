<?php
declare(strict_types=1);
namespace BabyKangaroo\Insights\Admin;

use BabyKangaroo\Insights\Filters;
use BabyKangaroo\Insights\Sources;

defined('ABSPATH') || exit;

/** Orders and revenue by traffic source, and every order of the range with where its shopper came from. */
final class OrdersPage implements Page
{
    public function __construct(private readonly Services $s) {}

    public function slug(): string { return 'bk-insights-orders'; }
    public function title(): string { return 'Замовлення'; }

    public function render(Filters $filters): void
    {
        Ui::open($this->slug(), 'Замовлення за джерелами', 'Які джерела приносять гроші. Джерело зберігається в кошику при першому додаванні товару й переходить у замовлення (видно й у колонці «Origin» списку замовлень WooCommerce).');
        Ui::filters($this->slug(), $filters, ['by' => ['list' => 'Список замовлень', 'summary' => 'Підсумок за джерелами'], 'group' => array_map(static fn (array $g): string => $g[0], Sources::GROUPS) + ['unknown' => 'Без джерела'], 'device' => Sources::DEVICES, 'landing' => 'text']);
        $orders = $this->s->orders->orders($filters);
        $revenue = array_sum(array_column($orders, 'total'));
        $attributed = count(array_filter($orders, static fn (array $row): bool => $row['group'] !== 'unknown'));
        Ui::cards([
            ['label' => 'Замовлення', 'value' => count($orders), 'icon' => 'clipboard'],
            ['label' => 'Виручка', 'value' => $revenue, 'icon' => 'money-alt', 'format' => 'money', 'tone' => 'ok'],
            ['label' => 'Середній чек', 'value' => $orders ? $revenue / count($orders) : 0, 'icon' => 'tag', 'format' => 'money'],
            ['label' => 'Оплачено', 'value' => count(array_filter($orders, static fn (array $row): bool => $row['paid'])), 'icon' => 'yes-alt', 'tone' => 'ok'],
            ['label' => 'З відомим джерелом', 'value' => Ui::share($attributed, count($orders)), 'icon' => 'location', 'format' => 'pct', 'hint' => 'Замовлення, оформлені після запуску відстеження джерел'],
        ]);
        $summary = $this->summary($filters);
        Ui::table('Виручка за джерелами', $summary['columns'], $summary['rows']);
        $list = $this->listReport($orders);
        Ui::table('Замовлення', $list['columns'], $list['rows']);
        Ui::close();
    }

    public function report(Filters $filters): ?array
    {
        return $filters->get('by') === 'summary' ? $this->summary($filters) : $this->listReport($this->s->orders->orders($filters));
    }

    private function summary(Filters $filters): array
    {
        $rows = [];
        $orders = $this->s->orders->orders($filters);
        $total = array_sum(array_column($orders, 'total'));
        foreach ($orders as $order) {
            $key = $order['source'];
            $rows[$key] ??= ['source' => $key, 'group' => $order['group'], 'orders' => 0, 'revenue' => 0.0, 'paid' => 0];
            $rows[$key]['orders']++;
            $rows[$key]['revenue'] += $order['total'];
            $rows[$key]['paid'] += $order['paid'] ? 1 : 0;
        }
        $rows = array_map(static fn (array $row): array => $row + ['share' => Ui::share($row['revenue'], $total), 'aov' => $row['revenue'] / max(1, $row['orders'])], array_values($rows));
        usort($rows, static fn (array $a, array $b): int => $b['revenue'] <=> $a['revenue']);
        return ['name' => 'orders-by-source', 'rows' => $rows, 'columns' => [
            'source' => ['label' => 'Джерело', 'type' => 'source'], 'group' => ['label' => 'Група', 'type' => 'group'],
            'orders' => ['label' => 'Замовлення', 'type' => 'int', 'total' => true], 'paid' => ['label' => 'Оплачено', 'type' => 'int', 'total' => true],
            'revenue' => ['label' => 'Виручка', 'type' => 'money', 'total' => true], 'share' => ['label' => 'Частка виручки', 'type' => 'share'], 'aov' => ['label' => 'Сер. чек', 'type' => 'money'],
        ]];
    }

    private function listReport(array $orders): array
    {
        return ['name' => 'orders', 'rows' => array_map(static fn (array $row): array => ['number' => '#' . $row['number'], 'paidText' => $row['paid'] ? 'так' : 'ні'] + $row, $orders), 'columns' => [
            'number' => ['label' => 'Замовлення', 'type' => 'link'], 'date' => ['label' => 'Дата', 'type' => 'date'], 'status' => ['label' => 'Статус'],
            'total' => ['label' => 'Сума', 'type' => 'money', 'total' => true], 'paidText' => ['label' => 'Оплачено'], 'source' => ['label' => 'Джерело', 'type' => 'source'],
            'group' => ['label' => 'Група', 'type' => 'group'], 'campaign' => ['label' => 'Кампанія'], 'landing' => ['label' => 'Сторінка входу', 'type' => 'path'], 'device' => ['label' => 'Пристрій', 'type' => 'device'],
        ]];
    }
}
