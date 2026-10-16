<?php
declare(strict_types=1);
namespace BabyKangaroo\Insights\Admin;

use BabyKangaroo\Insights\Filters;
use BabyKangaroo\Insights\Sources;

defined('ABSPATH') || exit;

/** Blocked secret-hunting requests (.env, wp-config, .git…) and bots that failed verification. Counts only, no addresses. */
final class SecurityPage implements Page
{
    public function __construct(private readonly Services $s) {}

    public function slug(): string { return 'bk-insights-security'; }
    public function title(): string { return 'Безпека'; }

    public function render(Filters $filters): void
    {
        Ui::open($this->slug(), 'Безпека', 'Запити, що шукають секрети й вразливості. Вітрина відповідає на них 404 ще до запуску будь-якого коду сторінки. Також — запити з підробленими заголовками ботів.');
        Ui::filters($this->slug(), $filters, ['pattern' => Sources::PROBES, 'landing' => 'text']);
        $patterns = $this->s->probes->byPattern($filters);
        $rows = $this->s->probes->rows($filters);
        $statuses = $this->s->traffic->split('bot', $filters, 'status');
        $disguised = array_sum(array_column(array_filter($rows, static fn (array $row): bool => $row['claimed'] !== '' && $row['claimed'] !== 'Other bot' && $row['claimed'] !== 'No user agent'), 'hits'));
        Ui::cards([
            ['label' => 'Заблоковано запитів', 'value' => array_sum($patterns), 'icon' => 'shield', 'tone' => 'warn'],
            ['label' => 'Різних адрес', 'value' => count(array_unique(array_column($rows, 'path'))), 'icon' => 'admin-links'],
            ['label' => 'Видавали себе за відомих ботів', 'value' => $disguised, 'icon' => 'warning', 'tone' => 'warn', 'hint' => 'Атаки з заголовком GPTBot, ClaudeBot, Googlebot тощо'],
            ['label' => 'Підроблені боти на сторінках', 'value' => $statuses['spoofed'] ?? 0, 'icon' => 'hidden', 'tone' => 'warn'],
        ]);
        Ui::chart('Заблоковані запити за днями', array_map(static fn (int $hits): array => ['probe' => $hits], $this->s->probes->daily($filters)), ['probe' => ['Заблоковано', '#dc2626']]);
        echo '<div class="bki-grid bki-grid--even">';
        Ui::table('За типом', ['type' => ['label' => 'Тип'], 'hits' => ['label' => 'Запити', 'type' => 'int', 'total' => true]], array_map(static fn (string $pattern, int $hits): array => ['type' => Sources::probe($pattern), 'hits' => $hits], array_keys($patterns), $patterns));
        $spoofed = new Filters(array_merge($filters->args(), ['status' => 'spoofed']));
        Ui::table('Підроблені боти', ['bot' => ['label' => 'Видає себе за'], 'hits' => ['label' => 'Запити', 'type' => 'int', 'total' => true], 'pages' => ['label' => 'Сторінок', 'type' => 'int'], 'last' => ['label' => 'Останній раз', 'type' => 'date']], $this->s->traffic->bots($spoofed), '', 'Підроблених ботів не було.');
        echo '</div>';
        $report = $this->report($filters);
        Ui::table('Заблоковані адреси', $report['columns'], $report['rows'], 'Шлях і заявлений бот; IP-адреси не зберігаються.', 'Атак не зафіксовано.');
        Ui::close();
    }

    public function report(Filters $filters): ?array
    {
        $rows = array_map(static fn (array $row): array => ['type' => Sources::probe($row['pattern']), 'claimedText' => $row['claimed'] ?: '—'] + $row, $this->s->probes->rows($filters));
        return ['name' => 'blocked-probes', 'rows' => $rows, 'columns' => [
            'type' => ['label' => 'Тип'], 'path' => ['label' => 'Шлях'], 'claimedText' => ['label' => 'Видає себе за'],
            'hits' => ['label' => 'Запити', 'type' => 'int', 'total' => true], 'first' => ['label' => 'Перший раз', 'type' => 'date'], 'last' => ['label' => 'Останній раз', 'type' => 'date'],
        ]];
    }
}
