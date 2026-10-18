<?php
declare(strict_types=1);
namespace BabyKangaroo\Packaging;

defined('ABSPATH') || exit;

/**
 * Keeps WooCommerce's single weight and size in step with the boxes, so everything that reads them
 * (cart weight, shipping rates, WC Ukr Shipping) stays right: weight = all boxes, size = the biggest box.
 * Products without boxes keep whatever WooCommerce already has.
 */
final class WooSync
{
    public function __construct(private readonly PackagingRepository $repository)
    {
    }

    /** Called on the product object before WooCommerce saves it. */
    public function product(\WC_Product $product): void
    {
        $boxes = $this->repository->own($product);
        if (!$boxes) {
            return;
        }
        self::write($product, $boxes);
        if (!$product->is_type('variable')) {
            return;
        }
        // Variations without their own boxes inherit the parent's weight and size (WooCommerce does that for empty fields).
        foreach ($product->get_children() as $id) {
            $variation = wc_get_product($id);
            if ($variation && !$this->repository->own($variation) && self::clear($variation)) {
                $variation->save();
            }
        }
    }

    /** Called on a variation object before WooCommerce saves it. */
    public function variation(\WC_Product_Variation $variation): void
    {
        $boxes = $this->repository->own($variation);
        if ($boxes) {
            self::write($variation, $boxes);
            return;
        }
        $parent = wc_get_product($variation->get_parent_id());
        if ($parent && $this->repository->own($parent)) {
            self::clear($variation);
        }
    }

    private static function write(\WC_Product $product, array $boxes): void
    {
        $largest = Boxes::largest($boxes);
        $product->set_weight(wc_format_decimal(Boxes::weight($boxes)));
        $product->set_length(wc_format_decimal($largest['length']));
        $product->set_width(wc_format_decimal($largest['width']));
        $product->set_height(wc_format_decimal($largest['height']));
    }

    /** Empty the variation's own fields; returns whether anything changed. */
    private static function clear(\WC_Product $variation): bool
    {
        $changed = false;
        foreach (['weight', 'length', 'width', 'height'] as $field) {
            if ($variation->{"get_{$field}"}('edit') !== '') {
                $variation->{"set_{$field}"}('');
                $changed = true;
            }
        }
        return $changed;
    }
}
