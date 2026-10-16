<?php
declare(strict_types=1);
namespace BabyKangaroo\Insights\Admin;

use BabyKangaroo\Insights\Filters;
use BabyKangaroo\Insights\Sources;

defined('ABSPATH') || exit;

/** Landing pages: where visitors from each source group arrive, with add-to-carts and orders per page. */
final class PagesPage implements Page
{
    public function __construct(private readonly Services $s) {}

    public function slug(): string { return 'bk-insights-pages'; }
    public function title(): string { return 'Сторінки входу'; }

    public function render(Filters $filters): void
    {
        Ui::open($this->slug(), 'Сторінки входу', 'На які сторінки потрапляють люди з пошуку, соцмереж, AI та реклами — і які з них продають.');
        Ui::filters($this->slug(), $filters, ['group' => array_map(static fn (array $g): string => $g[0], Sources::GROUPS), 'device' => Sources::DEVICES, 'landing' => 'text']);
        $report = $this->report($filters);
        Ui::table('Сторінки входу за групами джерел', $report['columns'], $report['rows'], 'Візити людей, що почали перегляд сайту з цієї сторінки.');
        Ui::close();
    }

    public function report(Filters $filters): ?array
    {
        $matrix = $this->s->traffic->landingMatrix($filters);
        $orders = $this->s->orders->totalsBy($filters, 'landing');
        $used = [];
        foreach ($matrix as $groups) { foreach (array_keys($groups) as $group) { if ($group !== '_carts') { $used[$group] = true; } } }
        $columns = ['path' => ['label' => 'Сторінка', 'type' => 'path'], 'total' => ['label' => 'Усього', 'type' => 'int', 'total' => true]];
        foreach (Sources::GROUPS as $group => [$label]) {
            if (isset($used[$group])) { $columns[$group] = ['label' => $label, 'type' => 'int', 'total' => true]; }
        }
        $columns += ['carts' => ['label' => 'У кошик', 'type' => 'int', 'total' => true], 'orders' => ['label' => 'Замовлення', 'type' => 'int', 'total' => true], 'revenue' => ['label' => 'Виручка', 'type' => 'money', 'total' => true]];
        $rows = [];
        foreach ($matrix as $path => $groups) {
            $row = ['path' => $path, 'total' => array_sum(array_diff_key($groups, ['_carts' => 0])), 'carts' => $groups['_carts'], 'orders' => $orders[$path]['orders'] ?? 0, 'revenue' => $orders[$path]['revenue'] ?? 0];
            foreach (array_keys($used) as $group) { $row[$group] = $groups[$group] ?? 0; }
            $rows[] = $row;
        }
        return ['name' => 'landing-pages', 'columns' => $columns, 'rows' => $rows];
    }
}
