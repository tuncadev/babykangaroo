<?php
declare(strict_types=1);
namespace BabyKangaroo\Modules\Homepage;

/** Trusted read-only provider contract, NOT an implementation of a Woo/DB/filesystem reader.
 * Return exact raw metadata rows (no unserialization) for the requested key; asset evidence
 * must come from current local attachment metadata and actual original bytes, within uploads.
 * Implementations must verify environment and identity independently, never accept public input.
 */
interface VariantMediaMetadataSource
{
    public function variation(string $key): array;
    public function attachment(int $id): array;
}

