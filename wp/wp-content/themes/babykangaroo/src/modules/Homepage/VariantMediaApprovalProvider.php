<?php
declare(strict_types=1);
namespace BabyKangaroo\Modules\Homepage;

/** Trusted operator-approved generation provider contract. Real adapter MUST independently
 * authenticate an authorized approval receipt and exact immutable generation scope, including a
 * durable non-shrinking set of known protected variants across rollback, before
 * returning bytes. A public payload, flag or matching content digest alone is NOT approval.
 * Neither this interface nor its consumer implements persistence or authentication.
 */
interface VariantMediaApprovalProvider
{
    /** Exact currently active immutable generation digest (null = not established). */
    public function activeDigest(): ?string;
    /** Canonical JSON bytes for a VERIFIED operator-approved generation, otherwise null. */
    public function verifiedGeneration(string $digest): ?string;
}

