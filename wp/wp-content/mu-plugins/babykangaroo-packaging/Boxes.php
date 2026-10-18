<?php
declare(strict_types=1);
namespace BabyKangaroo\Packaging;

defined('ABSPATH') || exit;

/**
 * A box list: [{"weight": 40, "length": 140, "width": 12, "height": 102}, …] in kg and cm (the shop's
 * WooCommerce units). One entry per shipping place (місце) of the manufacturer's packaging; no limit on count.
 */
final class Boxes
{
    /**
     * Clean a submitted or stored list. Empty rows are dropped; a row with any value missing or not positive
     * is reported in $invalid (1-based row numbers) and dropped.
     *
     * @param array<int, mixed> $rows
     * @param list<int> $invalid
     * @return list<array{weight: float, length: float, width: float, height: float}>
     */
    public static function sanitize(array $rows, array &$invalid = []): array
    {
        $clean = [];
        foreach (array_values($rows) as $index => $row) {
            $row = (array) $row;
            $values = [];
            foreach (['weight', 'length', 'width', 'height'] as $field) {
                $values[$field] = trim(str_replace(',', '.', (string) ($row[$field] ?? '')));
            }
            if (implode('', $values) === '') {
                continue;
            }
            $numbers = array_map(static fn (string $value): float => is_numeric($value) ? (float) $value : 0.0, $values);
            if (min($numbers) <= 0) {
                $invalid[] = $index + 1;
                continue;
            }
            $clean[] = [
                'weight' => round($numbers['weight'], 2),
                'length' => round($numbers['length'], 1),
                'width' => round($numbers['width'], 1),
                'height' => round($numbers['height'], 1),
            ];
        }
        return $clean;
    }

    /** @param list<array{weight: float}> $boxes */
    public static function weight(array $boxes): float
    {
        return round(array_sum(array_column($boxes, 'weight')), 2);
    }

    /**
     * The biggest box by volume, for WooCommerce's single size field.
     *
     * @param list<array{length: float, width: float, height: float}> $boxes
     * @return array{length: float, width: float, height: float}|null
     */
    public static function largest(array $boxes): ?array
    {
        $largest = null;
        foreach ($boxes as $box) {
            if ($largest === null || $box['length'] * $box['width'] * $box['height'] > $largest['length'] * $largest['width'] * $largest['height']) {
                $largest = $box;
            }
        }
        return $largest ? ['length' => $largest['length'], 'width' => $largest['width'], 'height' => $largest['height']] : null;
    }

    /** «3 місця, 80 кг» for admin summaries. */
    public static function summary(array $boxes): string
    {
        $count = count($boxes);
        $places = $count % 10 === 1 && $count % 100 !== 11 ? 'місце'
            : (in_array($count % 10, [2, 3, 4], true) && !in_array($count % 100, [12, 13, 14], true) ? 'місця' : 'місць');
        return sprintf('%d %s, %s кг', $count, $places, self::number(self::weight($boxes)));
    }

    public static function number(float $value): string
    {
        return rtrim(rtrim(number_format($value, 2, ',', ''), '0'), ',');
    }
}
