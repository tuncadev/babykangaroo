<?php
declare(strict_types=1);
namespace BabyKangaroo\Packaging;

defined('ABSPATH') || exit;

/**
 * The boxes of one ordered unit (variation + chosen add-ons) are copied onto the order line at checkout
 * (`_bk_packaging`: {boxes, complete}), so a later packaging change in the catalogue does not alter placed
 * orders. Lines without a copy (older or hand-made orders) use the catalogue's current boxes.
 */
final class OrderPackaging
{
    public const META = '_bk_packaging';

    public function __construct(private readonly PackagingRepository $repository)
    {
    }

    public function register(): void
    {
        add_action('woocommerce_checkout_create_order_line_item', [$this, 'snapshot'], 20, 3);
        add_action('woocommerce_after_order_itemmeta', [$this, 'display'], 10, 3);
        add_filter('woocommerce_hidden_order_itemmeta', static fn (array $hidden): array => array_merge($hidden, [self::META]));
    }

    public function snapshot(\WC_Order_Item_Product $item, string $key, array $values): void
    {
        $product = $item->get_product();
        if (!$product) {
            return;
        }
        $complete = true;
        $boxes = $this->repository->lineBoxes($product, (array) ($values['bk_addons'] ?? []), 1, $complete);
        if ($boxes) {
            $item->add_meta_data(self::META, ['boxes' => $boxes, 'complete' => $complete], true);
        }
    }

    /**
     * Boxes for the whole line (unit boxes × quantity).
     * $complete is false when the product or a chosen add-on has no boxes.
     */
    public function lineBoxes(\WC_Order_Item_Product $item, bool &$complete = true): array
    {
        $stored = $item->get_meta(self::META);
        if (is_array($stored) && !empty($stored['boxes'])) {
            $unit = Boxes::sanitize((array) $stored['boxes']);
            $complete = !empty($stored['complete']);
        } else {
            $product = $item->get_product();
            $unit = $product ? $this->repository->lineBoxes($product, (array) $item->get_meta('_bk_addons'), 1, $complete) : [];
            $complete = $complete && (bool) $unit;
        }
        $all = [];
        for ($i = 0; $i < max(1, (int) $item->get_quantity()); $i++) {
            $all = array_merge($all, $unit);
        }
        return $unit ? $all : [];
    }

    /** Order screen: a packing summary under each product line (admin only). */
    public function display(int $itemId, $item, $product): void
    {
        if (!$item instanceof \WC_Order_Item_Product) {
            return;
        }
        $complete = true;
        $boxes = $this->lineBoxes($item, $complete);
        if (!$boxes) {
            echo '<p class="description">Пакування: не задано.</p>';
            return;
        }
        $parts = array_map(static fn (array $box): string => sprintf('%s кг %s×%s×%s', Boxes::number($box['weight']),
            Boxes::number($box['length']), Boxes::number($box['width']), Boxes::number($box['height'])), $boxes);
        printf('<p class="description">Пакування: %s%s — %s</p>', esc_html(Boxes::summary($boxes)),
            $complete ? '' : esc_html(' (для частини опцій місця не задані)'), esc_html(implode('; ', $parts)));
    }
}
