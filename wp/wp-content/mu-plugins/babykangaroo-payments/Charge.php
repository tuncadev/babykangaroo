<?php
declare(strict_types=1);
namespace BabyKangaroo\Payments;

defined('ABSPATH') || exit;

/** A started payment attempt: where to send the customer and how the provider names the attempt. */
final class Charge
{
    public function __construct(public readonly string $url, public readonly string $reference)
    {
    }
}
