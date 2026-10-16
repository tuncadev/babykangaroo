<?php
declare(strict_types=1);
namespace BabyKangaroo\Insights\Admin;

use BabyKangaroo\Insights\Filters;
use BabyKangaroo\Insights\StatsRepository;

defined('ABSPATH') || exit;

/** Product popularity (views, direct, search, cart, checkout, paid) and on-site search, for the last days of the range preset. */
final class ProductsPage implements Page
{
    public function __construct(private readonly Services $s) {}

    public function slug(): string { return 'bk-insights-products'; }
    public function title(): string { return 'Товари й пошук'; }

    public function render(Filters $filters): void
    {
        Ui::open($this->slug(), 'Товари й пошук', 'Популярність товарів і що шукають на сайті. Рахується за останні дні до сьогодні.');
        Ui::filters($this->slug(), $filters, []);
        $days = $filters->days();
        $totals = $this->s->stats->totals($days);
        $labels = ['views' => ['Перегляди товарів', 'visibility'], 'direct' => ['Прямі заходи', 'external'], 'search' => ['Відкрито з пошуку', 'search'], 'searches' => ['Пошукові запити', 'editor-help'], 'cart' => ['Додано в кошик', 'cart'], 'checkout' => ['Оформлено', 'clipboard'], 'paid' => ['Оплачено онлайн', 'money-alt']];
        Ui::cards(array_map(static fn (string $key, array $label): array => ['label' => $label[0], 'value' => (int) ($totals[$key] ?? 0), 'icon' => $label[1]], array_keys($labels), $labels));
        $daily = array_map(static fn (array $row): array => ['views' => max(0, $row['views'] - $row['cart']), 'cart' => $row['cart']], $this->s->stats->daily($days));
        Ui::chart('Перегляди товарів і кошик за днями', $daily, ['views' => ['Перегляди', '#bae6fd'], 'cart' => ['У кошик', '#dc2626']]);
        $report = $this->report($filters);
        echo '<div class="bki-grid"><div>';
        Ui::table('Популярні товари', $report['columns'], $report['rows'], 'Бал = перегляди + 2 × кошик + 3 × оформлення + 4 × онлайн-оплата; свіжі дні важать більше.');
        echo '</div><div class="bki-stack">';
        $this->searches('Що шукають', $this->s->stats->searches($days, 15), false);
        $this->searches('Шукали, але не знайшли', $this->s->stats->searches($days, 15, true), true);
        echo '</div></div>';
        Ui::close();
    }

    public function report(Filters $filters): ?array
    {
        $rows = array_map(static fn (array $row): array => ['product' => get_the_title((int) $row['id']), 'edit' => (string) get_edit_post_link((int) $row['id'])] + $row, $this->s->stats->top($filters->days(), 'score', 50));
        $columns = ['product' => ['label' => 'Товар', 'type' => 'link'], 'score' => ['label' => 'Бал', 'type' => 'int']];
        $names = ['views' => 'Перегл.', 'direct' => 'Прямі', 'search' => 'Пошук', 'cart' => 'Кошик', 'checkout' => 'Оформл.', 'paid' => 'Оплач.'];
        foreach (StatsRepository::FIELDS as $field) { $columns[$field] = ['label' => $names[$field], 'type' => 'int', 'total' => true]; }
        return ['name' => 'products', 'columns' => $columns, 'rows' => $rows];
    }

    /** @param list<array{query: string, searches: int, clicks: int, results: int}> $rows */
    private function searches(string $title, array $rows, bool $missing): void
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
}
