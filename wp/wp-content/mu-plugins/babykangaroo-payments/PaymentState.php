<?php
declare(strict_types=1);
namespace BabyKangaroo\Payments;

defined('ABSPATH') || exit;

/** Provider-neutral result of a payment attempt. Amounts are in kopecks. */
final class PaymentState
{
    public const PAID = 'paid';
    public const PENDING = 'pending';
    public const FAILED = 'failed';
    public const REFUNDED = 'refunded';

    public function __construct(
        public readonly string $status,
        public readonly string $reference,
        public readonly ?int $amount = null,
        public readonly string $transaction = '',
        public readonly string $message = '',
    ) {
    }
}
