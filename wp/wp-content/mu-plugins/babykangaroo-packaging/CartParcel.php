<?php
declare(strict_types=1);
namespace BabyKangaroo\Packaging;

use BabyKangaroo\NovaPoshta\BranchEligibility;

defined('ABSPATH') || exit;

/**
 * The cart as one Nova Poshta shipment: every box of every unit and chosen add-on. It decides which branches
 * and parcel lockers can take the order (owner request 2026-10-18):
 *   weight  total kg (boxes; a line without boxes counts its WooCommerce weight per unit)
 *   place   the heaviest box, kg (branches limit the weight per place)
 *   locker  true only when every line has boxes, the total is at most 20 kg and every box fits a locker cell
 *           (Nova Poshta offer: up to 20 kg, 60×40×30 cm including packaging)
 * branchRequirements is derived from all packed places; null means compatibility is unknown.
 * Exposed in the Store API cart (extensions.babykangaroo-packaging) and as the `babykangaroo_cart_parcel` filter.
 */
final class CartParcel
{
    public function __construct(private readonly PackagingRepository $repository)
    {
    }

    public function register(): void
    {
        add_filter('babykangaroo_cart_parcel', fn ($parcel) => WC()->cart ? $this->forCart(WC()->cart) : $parcel);
        $extend = function (): void {
            if (!function_exists('woocommerce_store_api_register_endpoint_data')) {
                return;
            }
            woocommerce_store_api_register_endpoint_data([
                'endpoint' => \Automattic\WooCommerce\StoreApi\Schemas\V1\CartSchema::IDENTIFIER,
                'namespace' => 'babykangaroo-packaging',
                'data_callback' => fn (): array => WC()->cart ? $this->forCart(WC()->cart) : [],
                'schema_callback' => static fn (): array => [],
                'schema_type' => ARRAY_A,
            ]);
        };
        did_action('woocommerce_blocks_loaded') ? $extend() : add_action('woocommerce_blocks_loaded', $extend);
    }

    /** @return array{weight: float, place: float, boxes: int, locker: bool, complete: bool, packedBranchCheckout: bool, branchRequirements: ?array} */
    public function forCart(\WC_Cart $cart): array
    {
        $boxes = [];
        $complete = true;
        foreach ($cart->get_cart() as $item) {
            $product = $item['data'] ?? null;
            if (!$product instanceof \WC_Product || !$product->needs_shipping()) {
                continue;
            }
            $lineComplete = true;
            $line = $this->repository->lineBoxes($product, (array) ($item['bk_addons'] ?? []), (int) $item['quantity'], $lineComplete);
            if (!$this->repository->boxes($product)) {
                // No boxes entered: one place per unit from the WooCommerce weight (size unknown).
                $line = array_fill(0, max(1, (int) $item['quantity']), ['weight' => (float) $product->get_weight(), 'length' => 0.0, 'width' => 0.0, 'height' => 0.0]);
            }
            $complete = $complete && $lineComplete;
            $boxes = array_merge($boxes, $line);
        }
        $weight = Boxes::weight($boxes);
        $place = $boxes ? max(array_column($boxes, 'weight')) : 0.0;
        $branchRequirements = BranchEligibility::requirements($boxes, $complete);
        $packedBranchCheckout = BranchEligibility::enforced();
        $locker = $packedBranchCheckout
            ? BranchEligibility::accepts(BranchEligibility::LOCKER, $branchRequirements)
            : ($complete && $boxes && $weight <= 20 && !array_filter($boxes, [self::class, 'tooBigForLegacyLocker']));
        return ['weight' => $weight, 'place' => round((float) $place, 2), 'boxes' => count($boxes), 'locker' => $locker,
                'complete' => $complete, 'packedBranchCheckout' => $packedBranchCheckout, 'branchRequirements' => $branchRequirements];
    }

    /** Preserve the picker policy exactly while the packed-checkout rollout is disabled. */
    private static function tooBigForLegacyLocker(array $box): bool
    {
        $sides = [$box['length'], $box['width'], $box['height']];
        rsort($sides);
        return $sides[0] > 60 || $sides[1] > 40 || $sides[2] > 30;
    }
}
