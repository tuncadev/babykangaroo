<?php
declare(strict_types=1);
namespace BabyKangaroo\Insights;

defined('ABSPATH') || exit;

/** Report filters from the query string: date range (preset or from/to) and optional dimension filters. */
final class Filters
{
    public const PRESETS = ['today' => 'Сьогодні', 'yesterday' => 'Вчора', '7' => '7 днів', '30' => '30 днів', '90' => '90 днів', 'month' => 'Цей місяць', 'last-month' => 'Минулий місяць', '365' => 'Рік'];
    public const KEYS = ['group', 'source', 'device', 'campaign', 'content', 'landing', 'status', 'botgroup', 'pattern', 'by'];

    public string $from;
    public string $to;
    public string $preset;
    /** @var array<string, string> */
    public array $values = [];

    public function __construct(array $query, string $defaultPreset = '30')
    {
        $today = wp_date('Y-m-d');
        $date = static fn (mixed $value): string => is_string($value) && preg_match('/^\d{4}-\d{2}-\d{2}$/', $value) ? $value : '';
        $from = $date($query['from'] ?? '');
        $to = $date($query['to'] ?? '');
        $preset = isset($query['range']) && isset(self::PRESETS[$query['range']]) ? (string) $query['range'] : ($from || $to ? 'custom' : $defaultPreset);
        if ($preset !== 'custom') {
            [$from, $to] = self::presetRange($preset, $today);
        }
        $from = $from ?: $today;
        $to = $to ?: $today;
        if ($from > $to) { [$from, $to] = [$to, $from]; }
        $this->from = $from;
        $this->to = min($to, $today);
        $this->preset = $preset;
        foreach (self::KEYS as $key) {
            $value = isset($query[$key]) && is_string($query[$key]) ? sanitize_text_field(wp_unslash($query[$key])) : '';
            if ($value !== '') { $this->values[$key] = mb_substr($value, 0, 190); }
        }
    }

    /** @return array{0: string, 1: string} */
    private static function presetRange(string $preset, string $today): array
    {
        $day = static fn (string $modify): string => wp_date('Y-m-d', strtotime($today . ' ' . $modify));
        return match ($preset) {
            'today' => [$today, $today],
            'yesterday' => [$day('-1 day'), $day('-1 day')],
            'month' => [substr($today, 0, 8) . '01', $today],
            'last-month' => [wp_date('Y-m-01', strtotime(substr($today, 0, 8) . '01 -1 month')), wp_date('Y-m-t', strtotime(substr($today, 0, 8) . '01 -1 month'))],
            default => [$day('-' . (max(1, (int) $preset) - 1) . ' days'), $today],
        };
    }

    public function get(string $key, string $fallback = ''): string { return $this->values[$key] ?? $fallback; }

    public function days(): int { return (int) ((strtotime($this->to) - strtotime($this->from)) / DAY_IN_SECONDS) + 1; }

    /** The same number of days right before this range, for comparisons. */
    public function previous(): self
    {
        $copy = clone $this;
        $copy->to = wp_date('Y-m-d', strtotime($this->from . ' -1 day'));
        $copy->from = wp_date('Y-m-d', strtotime($this->from . ' -' . $this->days() . ' days'));
        return $copy;
    }

    /** @return list<string> every day of the range */
    public function dayList(): array
    {
        $days = [];
        for ($t = strtotime($this->from); $t <= strtotime($this->to); $t += DAY_IN_SECONDS) { $days[] = gmdate('Y-m-d', $t); }
        return $days;
    }

    /** @return array<string, string> query arguments that reproduce these filters */
    public function args(array $override = []): array
    {
        $args = $this->preset === 'custom' ? ['from' => $this->from, 'to' => $this->to] : ['range' => $this->preset];
        return array_filter(array_merge($args, $this->values, $override), static fn ($value): bool => $value !== '' && $value !== null);
    }

    public function label(): string
    {
        return $this->from === $this->to ? wp_date('j F Y', strtotime($this->from)) : wp_date('j M Y', strtotime($this->from)) . ' — ' . wp_date('j M Y', strtotime($this->to));
    }
}
