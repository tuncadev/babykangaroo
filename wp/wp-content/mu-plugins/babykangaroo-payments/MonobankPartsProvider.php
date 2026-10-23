<?php
declare(strict_types=1);
namespace BabyKangaroo\Payments;

defined('ABSPATH') || exit;

/**
 * «Покупка частинами» monobank: https://monobank.ua/api-docs/chast
 * There is no payment page: the shop creates an application for the buyer's phone, the buyer approves it in
 * the monobank app (first payment charged) and the application waits for the shop's confirmation. The shop
 * confirms at once (owner decision 2026-10-23), which activates the installments and pays the order.
 * Requests and callbacks are signed with Base64(HMAC-SHA256(body, sign key)) in the signature header.
 * Test mode uses monobank's public sandbox store (phone ending 1 approves, 3 is refused, 2 never answers).
 */
final class MonobankPartsProvider implements Provider, Refunds
{
    private const API = 'https://u2.monobank.com.ua';
    private const SANDBOX = 'https://u2-demo-ext.mono.st4g3.com';
    private const SANDBOX_STORE = 'test_store_with_confirm';
    private const SANDBOX_KEY = 'secret_98765432--123-123';
    public const PARTS_META = '_bk_parts';
    private const ATTEMPT_META = '_bk_parts_attempt';

    private string $url = self::SANDBOX;
    private string $store = '';
    private string $key = '';
    private int $min = 7;
    private int $max = 25;

    public function id(): string
    {
        return 'monoparts';
    }

    public function name(): string
    {
        return 'Покупка частинами monobank';
    }

    public function defaults(): array
    {
        return ['title' => 'Покупка частинами monobank', 'description' => 'Розділіть оплату на рівні платежі без переплат — підтвердження в застосунку monobank.'];
    }

    public function fields(): array
    {
        return [
            'store_id' => ['title' => 'Store ID', 'type' => 'text', 'default' => '', 'description' => 'Порожнє поле: MONO_STORE_ID з wp/.env (константа BK_MONO_PARTS_STORE_ID у wp-config). У тестовому режимі використовується пісочниця monobank.'],
            'sign_key' => ['title' => 'Ключ підпису', 'type' => 'password', 'default' => '', 'description' => 'Порожнє поле: MONO_SIGN_KEY з wp/.env (константа BK_MONO_PARTS_SIGN_KEY).'],
            'parts_min' => ['title' => 'Найменше платежів', 'type' => 'number', 'default' => '7', 'description' => 'Лише кількості, дозволені договором з monobank (3–25).'],
            'parts_max' => ['title' => 'Найбільше платежів', 'type' => 'number', 'default' => '25'],
        ];
    }

    public function configure(array $settings): void
    {
        $this->min = max(3, min(25, (int) ($settings['parts_min'] ?? 7)));
        $this->max = max($this->min, min(25, (int) ($settings['parts_max'] ?? 25)));
        if (($settings['testmode'] ?? 'yes') === 'yes') {
            [$this->url, $this->store, $this->key] = [self::SANDBOX, self::SANDBOX_STORE, self::SANDBOX_KEY];
            return;
        }
        $this->url = self::API;
        $this->store = trim((string) ($settings['store_id'] ?? '')) ?: (defined('BK_MONO_PARTS_STORE_ID') ? trim((string) BK_MONO_PARTS_STORE_ID) : '');
        $this->key = trim((string) ($settings['sign_key'] ?? '')) ?: (defined('BK_MONO_PARTS_SIGN_KEY') ? trim((string) BK_MONO_PARTS_SIGN_KEY) : '');
    }

    public function ready(): bool
    {
        return $this->store !== '' && $this->key !== '';
    }

    /** @return list<int> Payment counts the buyer can choose. */
    public function parts(): array
    {
        return range($this->min, $this->max);
    }

    public function start(\WC_Order $order, string $returnUrl, string $callbackUrl): Charge
    {
        $parts = (int) $order->get_meta(self::PARTS_META);
        if (!in_array($parts, $this->parts(), true)) {
            $parts = $this->min;
        }
        // monobank returns the existing application for a repeated store_order_id, so a retry needs a new one.
        $attempt = (int) $order->get_meta(self::ATTEMPT_META) + 1;
        $order->update_meta_data(self::ATTEMPT_META, $attempt);
        $total = round((float) $order->get_total(), 2);
        $response = $this->call('/api/order/create', [
            'store_order_id' => $order->get_id() . ($attempt > 1 ? '-' . $attempt : ''),
            'client_phone' => self::phone($order->get_billing_phone()),
            'total_sum' => $total,
            'invoice' => ['date' => $order->get_date_created()?->date('Y-m-d') ?? gmdate('Y-m-d'), 'number' => (string) $order->get_order_number(), 'source' => 'INTERNET'],
            'available_programs' => [['available_parts_count' => [$parts], 'type' => 'payment_installments']],
            'products' => $this->products($order, $total),
            'result_callback' => $callbackUrl,
        ]);
        if (empty($response['order_id'])) {
            throw new \RuntimeException('monobank: ' . ($response['message'] ?? 'no order'));
        }
        // No payment page: the customer goes to the result page, which waits for the approval in the app.
        return new Charge($returnUrl, (string) $response['order_id']);
    }

    public function callback(string $body, array $headers): ?array
    {
        $signature = (string) ($headers['signature'] ?? '');
        $data = json_decode($body, true);
        if ($signature === '' || !is_array($data) || !hash_equals($this->sign($body), $signature)) {
            return null;
        }
        $reference = (string) ($data['order_id'] ?? '');
        $orders = $reference === '' ? [] : wc_get_orders(['limit' => 1, 'return' => 'ids', 'meta_key' => ProviderGateway::REFERENCE_META, 'meta_value' => $reference]);
        return $orders ? ['order' => (int) $orders[0], 'reference' => $reference] : null;
    }

    public function status(\WC_Order $order, string $reference): ?PaymentState
    {
        try {
            $response = $this->call('/api/order/state', ['order_id' => $reference]);
            if (($response['state'] ?? '') === 'IN_PROCESS' && ($response['order_sub_state'] ?? '') === 'WAITING_FOR_STORE_CONFIRM') {
                // The buyer approved: confirm at once (owner decision), which activates the installments.
                $this->call('/api/order/confirm', ['order_id' => $reference]);
                $response = $this->call('/api/order/state', ['order_id' => $reference]);
            }
        } catch (\RuntimeException) {
            return null;
        }
        $state = (string) ($response['state'] ?? '');
        $sub = (string) ($response['order_sub_state'] ?? '');
        $status = match (true) {
            $state === 'SUCCESS' && $sub === 'RETURNED' => PaymentState::REFUNDED,
            $state === 'SUCCESS' => PaymentState::PAID, // ACTIVE or DONE
            $state === 'FAIL' => PaymentState::FAILED,
            default => PaymentState::PENDING,
        };
        return new PaymentState($status, $reference, null, $reference, $state === 'FAIL' ? self::failure($sub) : '');
    }

    public function refund(\WC_Order $order, string $reference, \WC_Order_Refund $refund, int $amount): void
    {
        $this->call('/api/order/return', [
            'order_id' => $reference,
            'sum' => round($amount / 100, 2),
            'store_return_id' => 'refund-' . $refund->get_id(),
            'return_money_to_card' => true,
        ]);
    }

    /** @return list<array{name: string, count: int, sum: float}> Lines that add up to the total (else one line). */
    private function products(\WC_Order $order, float $total): array
    {
        $products = [];
        foreach ($order->get_items(['line_item', 'shipping', 'fee']) as $item) {
            $line = round((float) $item->get_total() + (float) $item->get_total_tax(), 2);
            $count = $item instanceof \WC_Order_Item_Product ? max(1, (int) $item->get_quantity()) : 1;
            $name = mb_substr(wp_strip_all_tags(($item instanceof \WC_Order_Item_Shipping ? 'Доставка: ' : '') . $item->get_name()), 0, 128);
            if ($line > 0) {
                $unit = round($line / $count, 2);
                $products[] = abs($unit * $count - $line) < 0.005 ? ['name' => $name, 'count' => $count, 'sum' => $unit] : ['name' => $name . ' × ' . $count, 'count' => 1, 'sum' => $line];
            }
        }
        $sum = array_sum(array_map(static fn (array $p): float => $p['count'] * $p['sum'], $products));
        return $products !== [] && abs($sum - $total) < 0.005 ? $products : [['name' => sprintf('Замовлення №%s, BabyKangaroo', $order->get_order_number()), 'count' => 1, 'sum' => $total]];
    }

    private static function phone(string $phone): string
    {
        $digits = preg_replace('/\D+/', '', $phone);
        return '+' . (strlen($digits) === 10 && $digits[0] === '0' ? '38' . $digits : $digits);
    }

    private static function failure(string $sub): string
    {
        return match ($sub) {
            'CLIENT_NOT_FOUND' => 'Номер не належить клієнту monobank.',
            'EXCEEDED_SUM_LIMIT' => 'Сума перевищує ліміт покупки частинами.',
            'EXISTS_OTHER_OPEN_ORDER' => 'У покупця вже є інша незавершена заявка.',
            'NOT_ENOUGH_MONEY_FOR_INIT_DEBIT' => 'Недостатньо коштів для першого платежу.',
            'REJECTED_BY_CLIENT' => 'Покупець відхилив заявку.',
            'CLIENT_PUSH_TIMEOUT' => 'Покупець не підтвердив заявку протягом 15 хвилин.',
            default => $sub,
        };
    }

    private function sign(string $body): string
    {
        return base64_encode(hash_hmac('sha256', $body, $this->key, true));
    }

    /** @param array<string, mixed> $body @return array<string, mixed> */
    private function call(string $path, array $body): array
    {
        $json = (string) wp_json_encode($body, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        $result = wp_remote_post($this->url . $path, [
            'timeout' => 20,
            'headers' => ['Content-Type' => 'application/json', 'store-id' => $this->store, 'signature' => $this->sign($json)],
            'body' => $json,
        ]);
        $data = is_wp_error($result) ? null : json_decode(wp_remote_retrieve_body($result), true);
        $code = is_wp_error($result) ? 0 : (int) wp_remote_retrieve_response_code($result);
        if ($code < 200 || $code >= 300) {
            throw new \RuntimeException('monobank: ' . (is_array($data) ? ($data['message'] ?? "HTTP $code") : 'no response'));
        }
        return is_array($data) ? $data : [];
    }
}
