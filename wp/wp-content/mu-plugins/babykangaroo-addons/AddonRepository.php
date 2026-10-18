<?php
declare(strict_types=1);
namespace BabyKangaroo\Addons;

defined('ABSPATH') || exit;

/**
 * Product add-ons stored on the parent product as `_bk_addons`:
 *
 * [{"id": "pillow", "label": "Подушка", "prices": [
 *     {"when": {"Розмір спального місця": "1900*800мм"}, "price": "455.00", "cost": "400.00",
 *      "cells": {"cost": "Sofia!G27", "retail": "Sofia!I27"}}]}]
 *
 * `when` (attribute name => value, may be empty) selects the price for a variation; an add-on with
 * no matching price is not offered for that variation. Prices are whole hryvnias (owner rule).
 */
final class AddonRepository
{
    public const META = '_bk_addons';

    /** @return list<array{id:string,label:string,prices:list<array>}> */
    public function forProduct(\WC_Product $product): array
    {
        $parent = $product->get_parent_id() ? wc_get_product($product->get_parent_id()) : $product;
        $addons = $parent ? $parent->get_meta(self::META) : [];
        return is_array($addons) ? $addons : [];
    }

    /** Add-ons offered for one purchasable product/variation, each with its resolved price. */
    public function offered(\WC_Product $product): array
    {
        $attributes = $this->attributes($product);
        $offered = [];
        foreach ($this->forProduct($product) as $addon) {
            foreach ($addon['prices'] ?? [] as $entry) {
                if ($this->matches((array) ($entry['when'] ?? []), $attributes) && is_numeric($entry['price'] ?? null)) {
                    $offered[$addon['id']] = ['id' => $addon['id'], 'label' => $addon['label'], 'price' => (float) $entry['price']];
                    break;
                }
            }
        }
        return $offered;
    }

    /** The price entry of one add-on that applies to this product/variation (its `when` matches), or null. */
    public function entry(\WC_Product $product, string $id): ?array
    {
        $attributes = $this->attributes($product);
        foreach ($this->forProduct($product) as $addon) {
            if ($addon['id'] !== $id) {
                continue;
            }
            foreach ($addon['prices'] ?? [] as $entry) {
                if ($this->matches((array) ($entry['when'] ?? []), $attributes)) {
                    return $entry;
                }
            }
        }
        return null;
    }

    /** Variation attributes as display name => value (custom attributes). */
    public function attributes(\WC_Product $product): array
    {
        if (! $product->is_type('variation')) {
            return [];
        }
        $parent = wc_get_product($product->get_parent_id());
        $names = [];
        foreach ($parent ? $parent->get_attributes() : [] as $slug => $attribute) {
            $names[$slug] = $attribute->get_name();
        }
        $result = [];
        foreach ($product->get_attributes() as $slug => $value) {
            $result[$names[$slug] ?? $slug] = (string) $value;
        }
        return $result;
    }

    private function matches(array $when, array $attributes): bool
    {
        $normalized = [];
        foreach ($attributes as $name => $value) {
            $normalized[$this->norm($name)] = $this->norm($value);
        }
        foreach ($when as $name => $value) {
            if (($normalized[$this->norm((string) $name)] ?? null) !== $this->norm((string) $value)) {
                return false;
            }
        }
        return true;
    }

    private function norm(string $text): string
    {
        return mb_strtolower(trim(preg_replace('/\s+/u', ' ', $text)));
    }

    /** Validate and normalise add-ons before saving (admin box, migration, supplier updates). */
    public function sanitize(array $addons): array
    {
        $clean = [];
        foreach ($addons as $addon) {
            $label = sanitize_text_field((string) ($addon['label'] ?? ''));
            $id = sanitize_title((string) ($addon['id'] ?? $label));
            if ($label === '' || $id === '' || isset($clean[$id])) {
                continue;
            }
            $prices = [];
            foreach ((array) ($addon['prices'] ?? []) as $entry) {
                if (! is_numeric($entry['price'] ?? null) || (float) $entry['price'] < 0) {
                    continue;
                }
                $when = [];
                foreach ((array) ($entry['when'] ?? []) as $name => $value) {
                    if (trim((string) $name) !== '' && trim((string) $value) !== '') {
                        $when[sanitize_text_field((string) $name)] = sanitize_text_field((string) $value);
                    }
                }
                $prices[] = array_filter([
                    'when' => $when,
                    // Whole hryvnias, rounded up (owner rule 2026-10-14).
                    'price' => number_format(ceil(round((float) $entry['price'], 6)), 2, '.', ''),
                    'cost' => is_numeric($entry['cost'] ?? null) ? number_format((float) $entry['cost'], 2, '.', '') : null,
                    'cells' => is_array($entry['cells'] ?? null) ? array_map('sanitize_text_field', $entry['cells']) : null,
                ], static fn ($value) => $value !== null);
            }
            if ($prices) {
                $clean[$id] = ['id' => $id, 'label' => $label, 'prices' => $prices];
            }
        }
        return array_values($clean);
    }

    public function save(\WC_Product $product, array $addons): void
    {
        $addons = $this->sanitize($addons);
        $addons ? $product->update_meta_data(self::META, $addons) : $product->delete_meta_data(self::META);
        $product->save();
    }
}
