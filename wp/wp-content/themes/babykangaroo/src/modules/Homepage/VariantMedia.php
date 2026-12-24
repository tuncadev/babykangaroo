<?php
declare(strict_types=1);
namespace BabyKangaroo\Modules\Homepage;

/** Public media only when the exact imported variant row owns it. Parent galleries are an aggregate of all colors. */
final class VariantMedia
{
    /** @return array<int, array{image: string, gallery: list<string>}> */
    public static function forProducts(array $variations): array
    {
        $rows = []; $claims = [];
        foreach ($variations as $variation) {
            if (!$variation || !$variation->is_type('variation')) { continue; }
            $id = (int) $variation->get_id();
            // Woo's view getter may inherit the parent's thumbnail. Edit returns the stored direct ID.
            $main = self::positiveId($variation->get_image_id('edit'));
            $stored = $variation->get_meta('_bk_viorina_gallery_ids', true, 'edit');
            $ids = is_array($stored) ? array_values(array_unique(array_filter(array_map([self::class, 'positiveId'], $stored)))) : [];
            $color = self::color($variation);
            $rows[$id] = ['main' => $main, 'ids' => $ids, 'color' => $color];
            // Even an unverified direct assignment establishes a potentially conflicting sibling claim.
            foreach (array_unique(array_filter([$main, ...$ids])) as $attachment) {
                $claims[$attachment][$id] = $color;
            }
        }
        // Separate attachment records can also resolve to the exact same file URL.
        $urls = []; $urlClaims = [];
        foreach ($claims as $attachment => $owners) {
            $url = wp_get_attachment_image_url($attachment, 'large');
            if (!is_string($url) || $url === '') { continue; }
            $urls[$attachment] = $url;
            foreach ($owners as $id => $color) { $urlClaims[$url][$id] = $color; }
        }
        $result = [];
        foreach ($rows as $id => $row) {
            $result[$id] = ['image' => '', 'gallery' => []];
            $main = $row['main'];
            if (!$main || !in_array($main, $row['ids'], true)) { continue; }
            $allowed = static function (int $attachment) use ($row, $id, $urls, $urlClaims): bool {
                if (!isset($urls[$attachment])) { return false; }
                foreach ($urlClaims[$urls[$attachment]] ?? [] as $otherId => $otherColor) {
                    if ($otherId === $id) { continue; }
                    // Sharing is allowed only where both rows establish the same explicit color.
                    if ($row['color'] === null || $otherColor === null || $row['color'] !== $otherColor) { return false; }
                }
                return true;
            };
            if (!$allowed($main)) { continue; }
            $image = $urls[$main];
            $gallery = [];
            foreach ($row['ids'] as $attachment) {
                if ($attachment === $main || !$allowed($attachment)) { continue; }
                $url = $urls[$attachment];
                if ($url !== $image) { $gallery[] = $url; }
            }
            $result[$id] = ['image' => $image, 'gallery' => array_values(array_unique($gallery))];
        }
        return $result;
    }

    private static function positiveId(mixed $value): int
    {
        if (!is_int($value) && !(is_string($value) && preg_match('/^[1-9][0-9]*$/D', $value))) { return 0; }
        $id = filter_var($value, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
        return $id === false ? 0 : $id;
    }

    /** Exact raw color values, not a guess from filename or parent image. Unknown/wildcard is not proof of same color. */
    private static function color(object $variation): ?array
    {
        $colors = [];
        foreach ($variation->get_variation_attributes(false) as $key => $value) {
            $label = wc_attribute_label($key, $variation);
            if (!preg_match('/колір|цвет|color|colour|kolir|tsvet/iu', $key . ' ' . $label)) { continue; }
            if (!is_string($value) || $value === '') { return null; }
            $colors[$key] = $value;
        }
        if (!$colors) { return null; }
        ksort($colors);
        return $colors;
    }
}
