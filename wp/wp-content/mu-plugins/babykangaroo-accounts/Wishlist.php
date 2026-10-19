<?php
declare(strict_types=1);
namespace BabyKangaroo\Accounts;

defined('ABSPATH') || exit;

/**
 * The customer's favourites (product IDs) in user meta, so they follow the account to every device.
 * The browser's own list merges in on sign-in. «Усе до кошика» uses cartLines(): simple products and
 * variable products with a complete default variation can be added directly; others need a choice.
 */
final class Wishlist
{
    private const META = '_bk_wishlist';
    private const MAX = 200;

    /** @return list<int> */
    public function ids(\WP_User $user): array
    {
        return $this->clean((array) get_user_meta($user->ID, self::META, true));
    }

    /**
     * @param list<mixed> $ids
     * @return list<int>
     */
    public function save(\WP_User $user, array $ids, bool $merge): array
    {
        $ids = $this->clean($merge ? array_merge($this->ids($user), $ids) : $ids);
        update_user_meta($user->ID, self::META, $ids);
        return $ids;
    }

    /** @return list<array<string, mixed>> */
    public function cartLines(\WP_User $user): array
    {
        $lines = [];
        foreach ($this->ids($user) as $id) {
            $product = wc_get_product($id);
            if (!$product || $product->get_status() !== 'publish') {
                continue;
            }
            $line = ['id' => 0, 'name' => wp_strip_all_tags($product->get_name()), 'quantity' => 1, 'variation' => [], 'addons' => [], 'available' => false, 'needsChoice' => false];
            if ($product->is_type('variable')) {
                $variation = $this->defaultVariation($product);
                if (!$variation) {
                    $lines[] = ['needsChoice' => true] + $line;
                    continue;
                }
                $line['id'] = $variation->get_id();
                $line['available'] = $variation->is_purchasable() && $variation->is_in_stock();
                $values = wc_get_product_variation_attributes($variation->get_id());
                $defaults = $product->get_default_attributes();
                // Stored keys, not sanitize_title() of the name (it changed with the transliteration plugin).
                foreach ($product->get_attributes() as $key => $attribute) {
                    if ($attribute->get_variation()) {
                        $line['variation'][] = ['attribute' => $attribute->get_name(), 'value' => (string) ($values['attribute_' . $key] ?: ($defaults[$key] ?? ''))];
                    }
                }
            } else {
                $line['id'] = $product->get_id();
                $line['available'] = $product->is_purchasable() && $product->is_in_stock();
            }
            $lines[] = $line;
        }
        return $lines;
    }

    private function defaultVariation(\WC_Product $product): ?\WC_Product
    {
        $defaults = $product->get_default_attributes();
        $needed = array_filter($product->get_attributes(), static fn ($attribute) => $attribute->get_variation());
        if (count($defaults) < count($needed)) {
            return null; // no complete default choice: the shopper picks the size and colour
        }
        $attributes = [];
        foreach ($defaults as $key => $value) {
            $attributes['attribute_' . $key] = $value;
        }
        $id = (new \WC_Product_Data_Store_CPT())->find_matching_product_variation($product, $attributes);
        $variation = $id ? wc_get_product($id) : null;
        return $variation && $variation->get_status() === 'publish' ? $variation : null;
    }

    /**
     * @param array<mixed> $ids
     * @return list<int>
     */
    private function clean(array $ids): array
    {
        $ids = array_values(array_unique(array_filter(array_map('intval', $ids), static fn (int $id): bool => $id > 0)));
        $ids = array_values(array_filter($ids, static fn (int $id): bool => get_post_type($id) === 'product'));
        return array_slice($ids, 0, self::MAX);
    }
}
