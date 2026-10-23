<?php
declare(strict_types=1);
namespace BabyKangaroo\Payments;

defined('ABSPATH') || exit;

/** Applies provider payment states to WooCommerce orders and describes orders to the storefront. */
final class OrderPayments
{
    public function __construct(private readonly BankTransfer $bank)
    {
    }

    public function gateway(\WC_Order $order): ?ProviderGateway
    {
        $gateway = WC()->payment_gateways()->payment_gateways()[$order->get_payment_method()] ?? null;
        return $gateway instanceof ProviderGateway ? $gateway : null;
    }

    public function gatewayFor(string $provider): ?ProviderGateway
    {
        $gateway = WC()->payment_gateways()->payment_gateways()[ProviderGateway::PREFIX . $provider] ?? null;
        return $gateway instanceof ProviderGateway ? $gateway : null;
    }

    /** Asks the provider about the order's payment (the latest attempt unless a reference is given). */
    public function sync(\WC_Order $order, ?string $reference = null): void
    {
        $gateway = $this->gateway($order);
        // A paid order is only re-checked for a named attempt (a callback, e.g. a reversal).
        if ($reference === null && $order->is_paid()) {
            return;
        }
        $reference ??= (string) $order->get_meta(ProviderGateway::REFERENCE_META);
        if (!$gateway || $reference === '') {
            return;
        }
        $state = $gateway->provider->status($order, $reference);
        if ($state) {
            $this->apply($order, $gateway, $state);
        }
    }

    public function apply(\WC_Order $order, ProviderGateway $gateway, PaymentState $state): void
    {
        $name = $gateway->provider->name();
        if ($state->status === PaymentState::PAID && !$order->is_paid()) {
            if ($state->amount !== null && $state->amount !== Money::kopecks($order)) {
                $order->update_status('on-hold', sprintf('%s: сума оплати %s коп. не збігається з замовленням, перевірте вручну.', $name, $state->amount));
                return;
            }
            $order->add_order_note(sprintf('%s: оплату отримано (%s).', $name, $state->transaction ?: $state->reference));
            $order->payment_complete($state->transaction ?: $state->reference);
        } elseif ($state->status === PaymentState::FAILED && $order->needs_payment() && !$order->has_status('failed')
            && $state->reference === (string) $order->get_meta(ProviderGateway::REFERENCE_META)) {
            $order->update_status('failed', trim(sprintf('%s: оплату не завершено. %s', $name, $state->message)));
        } elseif ($state->status === PaymentState::REFUNDED && $order->is_paid() && !$order->has_status('refunded')) {
            $order->update_status('refunded', sprintf('%s: платіж повернено.', $name));
        }
    }

    /** @return array<string, mixed> What the storefront shows on the order result page. */
    public function view(\WC_Order $order): array
    {
        $gateway = $this->gateway($order);
        $bank = $order->get_payment_method() === BankTransfer::GATEWAY;
        $outcome = match (true) {
            $order->is_paid() && ($gateway !== null || $bank) => 'paid',
            $order->has_status(['failed', 'cancelled']) => 'failed',
            $gateway !== null => 'pending',
            $bank => 'bank', // waiting for the transfer: the storefront shows the bank details
            default => 'accepted', // cash on delivery, bank transfer and other offline methods
        };
        return [
            'id' => $order->get_id(),
            'number' => $order->get_order_number(),
            'outcome' => $outcome,
            'status' => $order->get_status(),
            'total' => Money::kopecks($order),
            'currency' => $order->get_currency(),
            'method' => $order->get_payment_method(),
            'methodTitle' => $order->get_payment_method_title(),
            'test' => $gateway?->testMode() ?? false,
            'online' => $gateway !== null,
            'installments' => $gateway?->provider instanceof MonobankPartsProvider, // pending = waiting for approval in the app
            'bankAccounts' => $outcome === 'bank' ? $this->bank->accounts($order) : [],
        ];
    }
}
