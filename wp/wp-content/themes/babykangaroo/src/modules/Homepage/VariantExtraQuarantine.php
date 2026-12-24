<?php
declare(strict_types=1);

namespace BabyKangaroo\Modules\Homepage;

/** Pure, opt-in association policy. No WP access, writes, or media-approval claims. */
final class VariantExtraQuarantine
{
    private const IDENTITY = ['variant_key', 'variant_id', 'offer_sku', 'source_record', 'source_revision'];

    /**
     * The source must be an externally verified exact-row snapshot, including original asset hashes.
     * A null effective gallery means hold: callers must NOT substitute the raw or parent gallery.
     * Even a successful exclusion does not prove the remaining images or direct main exact.
     * The caller must retain raw source claims separately from this filtered view.
     */
    public static function resolve(array $source, ?array $approval = null, bool $enabled = false): array
    {
        if (!$enabled) { return self::result('disabled', null); }
        $gallery = self::validatedGallery($source['gallery'] ?? null);
        if ($gallery === null || !self::identityValid($source) || !array_key_exists('direct_attachment_id', $source)
            || !self::nullableId($source['direct_attachment_id'])) {
            return self::result('hold_invalid_source', null);
        }
        if ($approval === null) { return self::result('no_override', $gallery); }
        if (($approval['schema'] ?? null) !== 1 || ($approval['approved'] ?? null) !== true) {
            return self::result('hold_unapproved', null);
        }
        foreach (self::IDENTITY as $key) {
            if (!array_key_exists($key, $approval) || $approval[$key] !== $source[$key]) {
                return self::result('hold_identity_or_revision', null);
            }
        }
        if (!array_key_exists('expected_direct_attachment_id', $approval)
            || $approval['expected_direct_attachment_id'] !== $source['direct_attachment_id']
            || ($approval['expected_gallery_sha256'] ?? null) !== self::galleryDigest($gallery)) {
            return self::result('hold_gallery_drift', null);
        }
        $entries = $approval['exclude'] ?? null;
        if (!is_array($entries) || !array_is_list($entries) || !$entries) {
            return self::result('hold_invalid_exclusions', null);
        }
        $excluded = [];
        foreach ($entries as $entry) {
            if (!is_array($entry) || !is_int($entry['position'] ?? null) || $entry['position'] <= 1
                || ($entry['role'] ?? null) !== 'extra' || !self::hashValid($entry['sha256'] ?? null)) {
                return self::result('hold_invalid_exclusions', null);
            }
            $position = $entry['position'];
            if (isset($excluded[$position])) { return self::result('hold_duplicate_exclusion', null); }
            $asset = $gallery[$position - 1] ?? null;
            if ($asset === null || $asset['position'] !== $position || $asset['role'] !== 'extra'
                || $asset['sha256'] !== $entry['sha256'] || $asset['attachment_id'] === $source['direct_attachment_id']) {
                return self::result('hold_position_role_or_hash', null);
            }
            $excluded[$position] = true;
        }
        // Original source position and stable order are preserved; never mutate the input source.
        $effective = array_values(array_filter($gallery, static fn(array $asset): bool => !isset($excluded[$asset['position']])));
        $positions = array_keys($excluded);
        sort($positions, SORT_NUMERIC);
        return self::result('quarantined', $effective, $positions);
    }

    /** Canonical logical gallery digest, not raw serialized DB metadata CAS. */
    public static function galleryDigest(array $gallery): ?string
    {
        $valid = self::validatedGallery($gallery);
        if ($valid === null) { return null; }
        return hash('sha256', json_encode($valid, JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES));
    }

    private static function result(string $state, ?array $gallery, array $positions = []): array
    {
        return ['state' => $state, 'effective_gallery' => $gallery, 'excluded_positions' => $positions, 'exact_media_proven' => false];
    }

    private static function identityValid(array $source): bool
    {
        foreach (['variant_key', 'variant_id', 'offer_sku'] as $key) {
            $value = $source[$key] ?? null;
            if (!is_string($value) || $value === '' || trim($value) !== $value) { return false; }
        }
        return str_starts_with($source['variant_key'], 'variant:')
            && str_ends_with($source['variant_key'], ':' . $source['variant_id'])
            && is_int($source['source_record'] ?? null) && $source['source_record'] > 0
            && self::hashValid($source['source_revision'] ?? null);
    }

    private static function hashValid(mixed $value): bool
    {
        return is_string($value) && preg_match('/^[0-9a-f]{64}$/D', $value) === 1;
    }

    private static function nullableId(mixed $value): bool
    {
        return $value === null || (is_int($value) && $value > 0);
    }

    private static function validatedGallery(mixed $gallery): ?array
    {
        if (!is_array($gallery) || !array_is_list($gallery)) { return null; }
        $canonical = []; $attachments = []; $hashes = [];
        foreach ($gallery as $i => $asset) {
            if (!is_array($asset) || ($asset['position'] ?? null) !== $i + 1
                || ($asset['role'] ?? null) !== ($i === 0 ? 'source_main' : 'extra')
                || !is_int($asset['attachment_id'] ?? null) || $asset['attachment_id'] <= 0
                || !self::hashValid($asset['sha256'] ?? null)
                || isset($attachments[$asset['attachment_id']]) || isset($hashes[$asset['sha256']])) { return null; }
            $attachments[$asset['attachment_id']] = true; $hashes[$asset['sha256']] = true;
            $canonical[] = ['position' => $asset['position'], 'role' => $asset['role'], 'attachment_id' => $asset['attachment_id'], 'sha256' => $asset['sha256']];
        }
        return $canonical;
    }
}
