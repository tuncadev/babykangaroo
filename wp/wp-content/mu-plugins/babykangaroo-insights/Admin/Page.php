<?php
declare(strict_types=1);
namespace BabyKangaroo\Insights\Admin;

use BabyKangaroo\Insights\Filters;

defined('ABSPATH') || exit;

/** One Product Analytics screen. report() returns the table behind the screen for CSV export (null: nothing to export). */
interface Page
{
    public function slug(): string;
    public function title(): string;
    public function render(Filters $filters): void;
    /** @return array{name: string, columns: array<string, array{label: string, type?: string}>, rows: list<array<string, mixed>>}|null */
    public function report(Filters $filters): ?array;
}
