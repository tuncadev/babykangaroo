<?php
declare(strict_types=1);
namespace BabyKangaroo\Payments;

defined('ABSPATH') || exit;

/**
 * One online payment provider with a hosted payment page.
 *
 * Callbacks are never trusted as-is: callback() only verifies the request and says which order and
 * payment it is about; the order is then updated from status(), asked of the provider server-to-server.
 */
interface Provider
{
    /** Short id used in the gateway id (bk_<id>) and callback URL. */
    public function id(): string;

    /** Name shown in the WooCommerce payment settings. */
    public function name(): string;

    /** @return array{title: string, description: string} Default checkout texts. */
    public function defaults(): array;

    /** @return array<string, array<string, mixed>> Provider credential fields (WooCommerce settings API format). */
    public function fields(): array;

    /** @param array<string, mixed> $settings The gateway's saved settings. */
    public function configure(array $settings): void;

    /** True when the provider has everything it needs to take payments. */
    public function ready(): bool;

    /** Creates a payment attempt for the order's current total and returns the payment page. */
    public function start(\WC_Order $order, string $returnUrl, string $callbackUrl): Charge;

    /**
     * Verifies a callback request.
     *
     * @param array<string, string> $headers Lower-case header names.
     * @return array{order: int, reference: string}|null Null when the request is not authentic.
     */
    public function callback(string $body, array $headers): ?array;

    /** Asks the provider for the state of one payment attempt; null when it cannot be read now. */
    public function status(\WC_Order $order, string $reference): ?PaymentState;
}
