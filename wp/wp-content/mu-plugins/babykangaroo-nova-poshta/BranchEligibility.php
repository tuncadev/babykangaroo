<?php
declare(strict_types=1);
namespace BabyKangaroo\NovaPoshta;

defined('ABSPATH') || exit;

/**
 * Eligibility from trusted, fully packed places (one checkout shipment/waybill).
 * This is independent of pricing and provider requests. Directory caps may narrow, not override, the service envelope.
 *
 * Domestic parcel rules, sections 23–24:
 * https://site-assets.novapost.com/4efac2a3-0aa1-4a85-818a-a548ff00cf0c.pdf#page=12
 * General branch and locker envelopes: https://novaposhta.ua/help/
 */
final class BranchEligibility
{
    public const REGULAR = 'regular';
    public const FREIGHT = 'freight';
    public const LOCKER = 'locker';

    private const VOLUME_DIVISOR = 4000.0;

    /** Keep legacy checkout until both backend and storefront can apply the policy and packing coverage is verified. */
    public static function enforced(): bool
    {
        return (string) get_option('bk_np_packed_branch_checkout', '0') === '1';
    }
    private const SERVICES = [
        self::REGULAR => ['dimensions' => [120, 70, 70], 'piece' => 30.0, 'total' => 30.0],
        self::FREIGHT => ['dimensions' => [300, 170, 170], 'piece' => 1000.0, 'total' => null],
        self::LOCKER => ['dimensions' => [60, 40, 30], 'piece' => 20.0, 'total' => 20.0],
    ];

    /**
     * @param list<array<string, mixed>> $boxes The exact shipment places, including quantities and selected add-ons.
     * @return array{count: int, actual: float, volumetric: float, piece: float, dimensions: array{float, float, float}}|null
     */
    public static function requirements(array $boxes, bool $complete): ?array
    {
        if (!$complete || !$boxes) {
            return null;
        }
        $actual = $volumetric = $heaviest = 0.0;
        $dimensions = [0.0, 0.0, 0.0];
        foreach ($boxes as $box) {
            if (!is_array($box)) {
                return null;
            }
            $values = [];
            foreach (['weight', 'length', 'width', 'height'] as $field) {
                $value = $box[$field] ?? null;
                if (!is_numeric($value) || !is_finite((float) $value) || (float) $value <= 0.0) {
                    return null;
                }
                $values[] = (float) $value;
            }
            [$weight, $length, $width, $height] = $values;
            $volumeWeight = ($length * $width * $height) / self::VOLUME_DIVISOR;
            if (!is_finite($volumeWeight) || $volumeWeight <= 0.0) {
                return null;
            }
            $actual += $weight;
            $volumetric += $volumeWeight;
            $heaviest = max($heaviest, $weight, $volumeWeight);
            $sides = [$length, $width, $height];
            rsort($sides, SORT_NUMERIC);
            foreach ($sides as $i => $side) {
                $dimensions[$i] = max($dimensions[$i], $side);
            }
        }
        $actual = round($actual, 2, PHP_ROUND_HALF_UP);
        $heaviest = round($heaviest, 2, PHP_ROUND_HALF_UP);
        if (!is_finite($actual) || !is_finite($volumetric) || $actual <= 0.0 || $heaviest <= 0.0) {
            return null;
        }
        return [
            'count' => count($boxes),
            'actual' => $actual,
            'volumetric' => round($volumetric, 2, PHP_ROUND_HALF_UP),
            'piece' => $heaviest,
            'dimensions' => $dimensions,
        ];
    }

    /**
     * @param array{count: int, actual: float, volumetric: float, piece: float, dimensions: array{float, float, float}}|null $parcel
     *   A summary from requirements(), never from checkout request values.
     */
    public static function accepts(string $service, ?array $parcel, ?float $directoryPiece = null, ?float $directoryTotal = null): bool
    {
        $limits = self::SERVICES[$service] ?? null;
        if ($parcel === null || $limits === null) {
            return false;
        }
        foreach ([$directoryPiece, $directoryTotal] as $cap) {
            if ($cap !== null && (!is_finite($cap) || $cap < 0.0)) {
                return false;
            }
        }
        foreach ($limits['dimensions'] as $i => $limit) {
            if ($parcel['dimensions'][$i] > $limit) {
                return false;
            }
        }
        $shipmentWeight = max($parcel['actual'], $parcel['volumetric']);
        return $parcel['piece'] <= $limits['piece']
            && !self::over($parcel['piece'], $directoryPiece)
            && !self::over($shipmentWeight, $limits['total'])
            && !self::over($shipmentWeight, $directoryTotal);
    }

    /** Zero and missing data mean no extra directory constraint, not unlimited eligibility. */
    private static function over(float $required, ?float $cap): bool
    {
        return $cap !== null && $cap > 0.0 && $required > $cap;
    }
}
