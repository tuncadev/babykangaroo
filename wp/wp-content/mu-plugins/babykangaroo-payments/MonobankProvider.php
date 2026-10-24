<?php
declare(strict_types=1);
namespace BabyKangaroo\Payments;

defined('ABSPATH') || exit;

/**
 * monopay (Monobank acquiring), invoices: https://api.monobank.ua/docs/acquiring.html
 * The same API serves test and live payments: a test token from https://api.monobank.ua/ gives the
 * sandbox (any Luhn-valid card number is accepted, nothing is charged). Webhooks carry an ECDSA
 * signature of the raw body in X-Sign, checked with the merchant public key (/api/merchant/pubkey).
 * Invoices and cancels carry the receipt lines (MonobankBasket), required when a PRRO is linked in web.monobank.ua.
 */
final class MonobankProvider implements Provider, Refunds
{
    private const API = 'https://api.monobank.ua/api/merchant';
    private const KEY_OPTION = 'babykangaroo_monobank_pubkey';

    private string $token = '';
    /** @var list<int> */
    private array $taxes = [];

    public function id(): string
    {
        return 'monobank';
    }

    public function name(): string
    {
        return 'monopay (Монобанк)';
    }

    public function defaults(): array
    {
        return ['title' => 'Онлайн карткою', 'description' => 'Visa, Mastercard, Apple Pay або Google Pay на захищеній сторінці monobank.'];
    }

    public function fields(): array
    {
        return ['token' => ['title' => 'X-Token', 'type' => 'password', 'default' => '', 'description' => 'Порожнє поле: токен MONOBANK_API_TOKEN з wp/.env (константа BK_MONOBANK_TOKEN у wp-config). Тестовий токен: https://api.monobank.ua/, робочий: web.monobank.ua.'],
            'taxes' => ['title' => 'Коди податкових ставок', 'type' => 'text', 'default' => '', 'description' => 'Потрібні, коли до monopay підключено касу Checkbox: коди ставок з порталу Checkbox (через кому), додаються до кожного рядка чека. Порожнє поле: без ставок (ПРРО monopay їх не використовує).']];
    }

    public function configure(array $settings): void
    {
        $this->taxes = array_values(array_map('intval', array_filter(array_map('trim', explode(',', (string) ($settings['taxes'] ?? ''))), 'is_numeric')));
        $this->token = trim((string) ($settings['token'] ?? ''));
        if ($this->token === '' && defined('BK_MONOBANK_TOKEN')) {
            $this->token = trim((string) BK_MONOBANK_TOKEN); // from wp/.env MONOBANK_API_TOKEN via deploy/setup-server.sh
        }
    }

    public function ready(): bool
    {
        return $this->token !== '';
    }

    public function start(\WC_Order $order, string $returnUrl, string $callbackUrl): Charge
    {
        $info = [
            'reference' => (string) $order->get_id(),
            'destination' => sprintf('Оплата замовлення №%s, BabyKangaroo', $order->get_order_number()),
        ];
        $basket = MonobankBasket::forOrder($order, $this->taxes);
        if ($basket !== null) {
            $info['basketOrder'] = $basket;
        } else {
            $order->add_order_note('monopay: рядки чека не збігаються з сумою замовлення, рахунок створено без них — перевірте фіскальний чек вручну.');
        }
        if (is_email($order->get_billing_email())) {
            $info['customerEmails'] = [$order->get_billing_email()]; // the fiscal receipt is e-mailed to the customer
        }
        $response = $this->call('POST', '/invoice/create', [
            'amount' => Money::kopecks($order),
            'ccy' => 980,
            'merchantPaymInfo' => $info,
            'redirectUrl' => $returnUrl,
            'webHookUrl' => $callbackUrl,
            'validity' => DAY_IN_SECONDS,
            'paymentType' => 'debit',
        ]);
        if (empty($response['invoiceId']) || empty($response['pageUrl'])) {
            throw new \RuntimeException('monopay: ' . ($response['errText'] ?? 'no invoice'));
        }
        return new Charge((string) $response['pageUrl'], (string) $response['invoiceId']);
    }

    public function callback(string $body, array $headers): ?array
    {
        $signature = base64_decode((string) ($headers['x-sign'] ?? ''), true);
        $data = json_decode($body, true);
        if (!$signature || !is_array($data) || !$this->verified($body, $signature)) {
            return null;
        }
        $order = (int) ($data['reference'] ?? 0);
        $invoice = (string) ($data['invoiceId'] ?? '');
        return $order > 0 && $invoice !== '' ? ['order' => $order, 'reference' => $invoice] : null;
    }

    public function status(\WC_Order $order, string $reference): ?PaymentState
    {
        try {
            $response = $this->call('GET', '/invoice/status?invoiceId=' . rawurlencode($reference));
        } catch (\RuntimeException) {
            return null;
        }
        if (($response['reference'] ?? '') !== (string) $order->get_id()) {
            return null;
        }
        $status = match ((string) ($response['status'] ?? '')) {
            'success' => PaymentState::PAID,
            'failure', 'expired' => PaymentState::FAILED,
            'reversed' => PaymentState::REFUNDED,
            default => PaymentState::PENDING, // created, processing, hold
        };
        return new PaymentState($status, $reference, isset($response['amount']) ? (int) $response['amount'] : null,
            $reference, (string) ($response['failureReason'] ?? ''));
    }

    public function refund(\WC_Order $order, string $reference, \WC_Order_Refund $refund, int $amount): void
    {
        $items = MonobankBasket::forRefund($order, $refund, $amount, $this->taxes);
        if ($items === null) {
            throw new \RuntimeException('вкажіть у поверненні товари та кількість (потрібно для чека повернення)');
        }
        $this->call('POST', '/invoice/cancel', [
            'invoiceId' => $reference,
            'extRef' => 'refund-' . $refund->get_id(),
            'amount' => $amount,
            // FiscalizationItem has no total/unit, unlike basketOrder.
            'items' => array_map(static fn (array $item): array => array_intersect_key($item, array_flip(['name', 'qty', 'sum', 'code', 'tax'])), $items),
        ]);
    }

    private function verified(string $body, string $signature): bool
    {
        // The key can rotate: on a mismatch fetch it once more before rejecting.
        foreach ([false, true] as $refresh) {
            $pem = $this->publicKey($refresh);
            if ($pem !== '' && openssl_verify($body, $signature, $pem, OPENSSL_ALGO_SHA256) === 1) {
                return true;
            }
        }
        return false;
    }

    private function publicKey(bool $refresh): string
    {
        $saved = get_option(self::KEY_OPTION, []);
        $owner = hash('sha256', $this->token);
        if (!$refresh && is_array($saved) && ($saved['token'] ?? '') === $owner) {
            return (string) $saved['pem'];
        }
        try {
            $pem = (string) base64_decode((string) ($this->call('GET', '/pubkey')['key'] ?? ''), true);
        } catch (\RuntimeException) {
            return '';
        }
        update_option(self::KEY_OPTION, ['token' => $owner, 'pem' => $pem], false);
        return $pem;
    }

    /** @param array<string, mixed>|null $body @return array<string, mixed> */
    private function call(string $method, string $path, ?array $body = null): array
    {
        $result = wp_remote_request(self::API . $path, [
            'method' => $method,
            'timeout' => 20,
            'headers' => ['X-Token' => $this->token, 'Content-Type' => 'application/json'],
            'body' => $body === null ? null : wp_json_encode($body),
        ]);
        $data = is_wp_error($result) ? null : json_decode(wp_remote_retrieve_body($result), true);
        $code = is_wp_error($result) ? 0 : (int) wp_remote_retrieve_response_code($result);
        if (!is_array($data) || $code < 200 || $code >= 300) {
            throw new \RuntimeException('monopay: ' . (is_array($data) ? ($data['errText'] ?? "HTTP $code") : 'no response'));
        }
        return $data;
    }
}
