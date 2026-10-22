<?php
declare(strict_types=1);
namespace BabyKangaroo\Accounts;

defined('ABSPATH') || exit;

/** Read legacy and current attribute keys without rewriting products or historical orders. */
final class ReorderChoices
{
    /** @return array{variation: list<array{attribute: string, value: string}>, needsChoice: bool} */
    public function resolve(\WC_Product $product, \WC_Product $parent, \WC_Order_Item_Product $item): array
    {
        $variation = [];
        $stored = $product->get_attributes();
        foreach ($parent->get_attributes() as $key => $attribute) {
            if (!$attribute->get_variation()) { continue; }
            $name = $attribute->get_name();
            $aliases = array_unique([$key, $name, sanitize_title($name)]);
            $values = [];
            foreach ($aliases as $alias) {
                if (isset($stored[$alias]) && $stored[$alias] !== '') { $values[] = $stored[$alias]; }
            }
            foreach ($item->get_meta_data() as $meta) {
                $metaKey = preg_replace('/^attribute_/', '', (string) $meta->key);
                if (in_array($metaKey, $aliases, true) || in_array(sanitize_title($metaKey), $aliases, true)) {
                    if (!is_scalar($meta->value)) { return ['variation' => [], 'needsChoice' => true]; }
                    if ((string) $meta->value !== '') { $values[] = (string) $meta->value; }
                }
            }
            $choices = [];
            foreach ($values as $value) {
                $choice = $this->validChoice($attribute, (string) $value);
                // Missing, removed or conflicting values must never become an assumed option.
                if ($choice === null) { return ['variation' => [], 'needsChoice' => true]; }
                $choices[] = $choice;
            }
            $choices = array_values(array_unique($choices));
            if (count($choices) !== 1) { return ['variation' => [], 'needsChoice' => true]; }
            $variation[] = ['attribute' => $name, 'value' => $choices[0]];
        }
        return ['variation' => $variation, 'needsChoice' => false];
    }

    private function validChoice(\WC_Product_Attribute $attribute, string $value): ?string
    {
        if (!$attribute->is_taxonomy()) {
            return in_array($value, array_map('strval', $attribute->get_options()), true) ? $value : null;
        }
        // get_slugs() may create missing terms; resolving an old order must stay read-only.
        foreach ($attribute->get_options() as $option) {
            $term = get_term_by(is_int($option) ? 'id' : 'name', $option, $attribute->get_name());
            if ($term && !is_wp_error($term) && in_array($value, [$term->slug, $term->name], true)) {
                return $term->slug;
            }
        }
        return null;
    }
}
