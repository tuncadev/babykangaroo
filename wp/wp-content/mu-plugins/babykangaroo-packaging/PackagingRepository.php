<?php
declare(strict_types=1);
namespace BabyKangaroo\Packaging;

use BabyKangaroo\Addons\AddonRepository;

defined('ABSPATH') || exit;

/**
 * Where the boxes live (owner request 2026-10-18):
 * - `_bk_packaging` on a simple product, a variable parent (default for its variations) and a variation
 *   (its own packaging, e.g. a car bed with the lift mechanism). A variation without its own list ships in
 *   the parent's boxes.
 * - `_bk_addon_packaging` on the parent: [{"addon": "pillow", "when": {…}, "boxes": […]}] — one list per add-on
 *   price entry of babykangaroo-addons (same `when`), shipped only when the customer chose that add-on.
 */
final class PackagingRepository
{
    public const META = '_bk_packaging';
    public const ADDON_META = '_bk_addon_packaging';

    public function __construct(private readonly ?AddonRepository $addons)
    {
    }

    /** The product's or variation's own list (no inheritance). */
    public function own(\WC_Product $product): array
    {
        $boxes = $product->get_meta(self::META);
        return is_array($boxes) ? Boxes::sanitize($boxes) : [];
    }

    /** What one unit ships in: the variation's own list, otherwise its parent's. */
    public function boxes(\WC_Product $product): array
    {
        $boxes = $this->own($product);
        if (!$boxes && $product->get_parent_id() && ($parent = wc_get_product($product->get_parent_id()))) {
            $boxes = $this->own($parent);
        }
        return $boxes;
    }

    /** @param list<array> $boxes */
    public function setOwn(\WC_Product $product, array $boxes): void
    {
        $boxes ? $product->update_meta_data(self::META, $boxes) : $product->delete_meta_data(self::META);
    }

    /** @return list<array{addon: string, when: array<string, string>, boxes: list<array>}> */
    public function addonLists(\WC_Product $parent): array
    {
        $lists = $parent->get_meta(self::ADDON_META);
        return is_array($lists) ? array_values(array_filter($lists, static fn ($list): bool => is_array($list) && !empty($list['addon']))) : [];
    }

    /** @param list<array{addon: string, when: array, boxes: list<array>}> $lists */
    public function setAddonLists(\WC_Product $parent, array $lists): void
    {
        $lists = array_values(array_filter($lists, static fn (array $list): bool => (bool) $list['boxes']));
        $lists ? $parent->update_meta_data(self::ADDON_META, $lists) : $parent->delete_meta_data(self::ADDON_META);
    }

    /** Boxes of one add-on for this product/variation (the list whose `when` is the matching price entry's). */
    public function addonBoxes(\WC_Product $product, string $addonId): array
    {
        $entry = $this->addons?->entry($product, $addonId);
        if ($entry === null) {
            return [];
        }
        $parent = $product->get_parent_id() ? wc_get_product($product->get_parent_id()) : $product;
        foreach ($parent ? $this->addonLists($parent) : [] as $list) {
            if ($list['addon'] === $addonId && self::sameWhen((array) ($list['when'] ?? []), (array) ($entry['when'] ?? []))) {
                return Boxes::sanitize((array) $list['boxes']);
            }
        }
        return [];
    }

    /**
     * Every box of one cart or order line: the unit's boxes plus the chosen add-ons' boxes, times the quantity.
     * $complete is false when the unit or a chosen add-on has no boxes entered.
     *
     * @param list<string> $addonIds
     */
    public function lineBoxes(\WC_Product $product, array $addonIds, int $quantity, bool &$complete = true): array
    {
        $unit = $this->boxes($product);
        $complete = (bool) $unit;
        foreach ($addonIds as $id) {
            $boxes = $this->addonBoxes($product, (string) $id);
            $complete = $complete && (bool) $boxes;
            $unit = array_merge($unit, $boxes);
        }
        $all = [];
        for ($i = 0; $i < max(1, $quantity); $i++) {
            $all = array_merge($all, $unit);
        }
        return $all;
    }

    public static function sameWhen(array $a, array $b): bool
    {
        $norm = static function (array $when): array {
            $result = [];
            foreach ($when as $name => $value) {
                $result[mb_strtolower(trim((string) $name))] = mb_strtolower(trim(preg_replace('/\s+/u', ' ', (string) $value)));
            }
            ksort($result);
            return $result;
        };
        return $norm($a) === $norm($b);
    }
}
