<?php
declare(strict_types=1);
namespace BabyKangaroo\Payments;

defined('ABSPATH') || exit;

/**
 * Hutko (PUMB acquiring), hosted checkout: https://docs.hutko.org/uk/docs/page/3/
 * Fondy-compatible protocol 1.0: JSON wrapped in {"request": …}, SHA1 signature of the merchant password
 * and the non-empty parameter values sorted by key, joined with "|".
 * In test mode without own credentials it uses Hutko's public test merchant (docs page 2).
 */
final class HutkoProvider implements Provider
{
    private const API = 'https://pay.hutko.org/api';
    private const TEST_MERCHANT = '1700002';
    private const TEST_PASSWORD = 'test';

    private string $merchant = '';
    private string $password = '';

    public function id(): string
    {
        return 'hutko';
    }

    public function name(): string
    {
        return 'Hutko (ПУМБ)';
    }

    public function defaults(): array
    {
        return ['title' => 'Онлайн карткою', 'description' => 'Visa, Mastercard, Apple Pay або Google Pay на захищеній сторінці Hutko (ПУМБ).'];
    }

    public function fields(): array
    {
        return [
            'merchant_id' => ['title' => 'Merchant ID', 'type' => 'text', 'default' => '', 'description' => 'У тестовому режимі порожнє поле означає публічний тестовий мерчант Hutko.'],
            'secret_key' => ['title' => 'Пароль платежів (payment key)', 'type' => 'password', 'default' => ''],
        ];
    }

    public function configure(array $settings): void
    {
        $test = ($settings['testmode'] ?? 'yes') === 'yes';
        $this->merchant = trim((string) ($settings['merchant_id'] ?? ''));
        $this->password = trim((string) ($settings['secret_key'] ?? ''));
        if ($test && $this->merchant === '' && $this->password === '') {
            [$this->merchant, $this->password] = [self::TEST_MERCHANT, self::TEST_PASSWORD];
        }
    }

    public function ready(): bool
    {
        return ctype_digit($this->merchant) && $this->password !== '';
    }

    public function start(\WC_Order $order, string $returnUrl, string $callbackUrl): Charge
    {
        // Unique per attempt (a failed order can be paid again) and per site (the test merchant is shared).
        $reference = sprintf('bk%d-%d-%s', $order->get_id(), time(), substr(md5(home_url()), 0, 6));
        $response = $this->call('/checkout/url/', array_filter([
            'order_id' => $reference,
            'merchant_id' => $this->merchant,
            'order_desc' => sprintf('Замовлення №%s, BabyKangaroo', $order->get_order_number()),
            'amount' => (string) Money::kopecks($order),
            'currency' => $order->get_currency(),
            'response_url' => $returnUrl,
            'server_callback_url' => $callbackUrl,
            'lang' => 'uk',
            'sender_email' => $order->get_billing_email(),
        ], static fn ($value) => $value !== ''));
        if (($response['response_status'] ?? '') !== 'success' || empty($response['checkout_url'])) {
            throw new \RuntimeException('Hutko: ' . ($response['error_message'] ?? 'no checkout_url'));
        }
        return new Charge((string) $response['checkout_url'], $reference);
    }

    public function callback(string $body, array $headers): ?array
    {
        $data = json_decode($body, true);
        if (!is_array($data)) {
            parse_str($body, $data);
        }
        $data = is_array($data['response'] ?? null) ? $data['response'] : $data;
        $reference = (string) ($data['order_id'] ?? '');
        $signature = (string) ($data['signature'] ?? '');
        unset($data['signature'], $data['response_signature_string']);
        if (!preg_match('/^bk(\d+)-/', $reference, $match) || (string) ($data['merchant_id'] ?? '') !== $this->merchant
            || !hash_equals($this->sign($data), $signature)) {
            return null;
        }
        return ['order' => (int) $match[1], 'reference' => $reference];
    }

    public function status(\WC_Order $order, string $reference): ?PaymentState
    {
        try {
            $response = $this->call('/status/order_id', ['order_id' => $reference, 'merchant_id' => $this->merchant]);
        } catch (\RuntimeException) {
            return null;
        }
        if (($response['response_status'] ?? '') === 'failure') {
            // 1018 "Order not found": the customer left before the payment page created the order.
            return ($response['error_code'] ?? '') == 1018 ? new PaymentState(PaymentState::PENDING, $reference) : null;
        }
        $status = match ((string) ($response['order_status'] ?? '')) {
            'approved' => PaymentState::PAID,
            'declined', 'expired' => PaymentState::FAILED,
            'reversed' => PaymentState::REFUNDED,
            default => PaymentState::PENDING,
        };
        return new PaymentState($status, $reference, isset($response['amount']) ? (int) $response['amount'] : null,
            (string) ($response['payment_id'] ?? ''), (string) ($response['response_description'] ?? ''));
    }

    /** @param array<string, mixed> $params @return array<string, mixed> */
    private function call(string $path, array $params): array
    {
        $params['signature'] = $this->sign($params);
        $result = wp_remote_post(self::API . $path, [
            'timeout' => 20,
            'headers' => ['Content-Type' => 'application/json'],
            'body' => wp_json_encode(['request' => $params]),
        ]);
        $data = is_wp_error($result) ? null : json_decode(wp_remote_retrieve_body($result), true);
        if (!is_array($data) || !is_array($data['response'] ?? null)) {
            throw new \RuntimeException('Hutko: no response');
        }
        return $data['response'];
    }

    /** @param array<string, mixed> $params */
    private function sign(array $params): string
    {
        $values = [];
        ksort($params, SORT_STRING);
        foreach ($params as $value) {
            $value = is_array($value) ? (string) wp_json_encode($value) : (string) $value;
            if ($value !== '') {
                $values[] = $value;
            }
        }
        return sha1($this->password . ($values ? '|' . implode('|', $values) : ''));
    }
}
