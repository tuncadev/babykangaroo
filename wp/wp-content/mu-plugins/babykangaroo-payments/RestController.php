<?php
declare(strict_types=1);
namespace BabyKangaroo\Payments;

defined('ABSPATH') || exit;

/**
 * GET  babykangaroo/v1/payments/methods            enabled payment methods for the checkout page.
 * GET  babykangaroo/v1/payments/bank-details       the shop's bank accounts for the storefront's /rekvizyty page.
 * POST babykangaroo/v1/payments/order              {order, key, action: view|sync|pay}; the order key is the
 *                                                  secret (as on WooCommerce's own order-received page).
 * POST babykangaroo/v1/payments/<provider>/callback provider notifications, relayed by the storefront; the
 *                                                  provider verifies them, then the order is re-read from it.
 */
final class RestController
{
    private const NAMESPACE = 'babykangaroo/v1';

    public function __construct(private readonly OrderPayments $payments, private readonly BankTransfer $bank)
    {
    }

    public function register(): void
    {
        add_action('rest_api_init', function (): void {
            register_rest_route(self::NAMESPACE, '/payments/methods', ['methods' => 'GET', 'callback' => [$this, 'methods'], 'permission_callback' => '__return_true']);
            register_rest_route(self::NAMESPACE, '/payments/bank-details', ['methods' => 'GET', 'callback' => [$this, 'bankDetails'], 'permission_callback' => '__return_true']);
            register_rest_route(self::NAMESPACE, '/payments/order', ['methods' => 'POST', 'callback' => [$this, 'order'], 'permission_callback' => '__return_true']);
            register_rest_route(self::NAMESPACE, '/payments/(?P<provider>[a-z]{2,20})/callback', ['methods' => 'POST', 'callback' => [$this, 'callback'], 'permission_callback' => '__return_true']);
        });
    }

    public function methods(): \WP_REST_Response
    {
        $methods = [];
        foreach (WC()->payment_gateways()->payment_gateways() as $gateway) {
            if ($gateway->enabled !== 'yes' || !$gateway->is_available()) {
                continue;
            }
            $parts = $gateway instanceof ProviderGateway && $gateway->provider instanceof MonobankPartsProvider ? $gateway->provider->parts() : null;
            $methods[] = [
                'id' => $gateway->id,
                'title' => wp_strip_all_tags((string) $gateway->get_title()),
                'description' => wp_strip_all_tags((string) $gateway->get_description()),
                'kind' => $parts !== null ? 'parts' : ($gateway instanceof ProviderGateway ? 'online' : match ($gateway->id) { 'cod' => 'receipt', 'bacs' => 'bank', default => 'other' }),
                'test' => $gateway instanceof ProviderGateway && $gateway->testMode(),
            ] + ($parts !== null ? ['parts' => $parts] : []);
        }
        return $this->noStore(new \WP_REST_Response($methods));
    }

    public function bankDetails(): \WP_REST_Response
    {
        return $this->noStore(new \WP_REST_Response($this->bank->publicAccounts()));
    }

    public function order(\WP_REST_Request $request): \WP_REST_Response|\WP_Error
    {
        $id = (int) $request->get_param('order');
        $order = wc_get_order($id);
        $key = (string) $request->get_param('key');
        if (!$this->matchesOrder($order, $id, $key)) {
            return new \WP_Error('not_found', 'Замовлення не знайдено.', ['status' => 404]);
        }
        $action = (string) $request->get_param('action');
        $redirect = null;
        if ($action === 'sync') {
            $this->payments->sync($order);
        } elseif ($action === 'pay') {
            $this->payments->sync($order); // never start a second payment for an order that was just paid
            $gateway = $this->payments->gateway($order);
            if (!$gateway || !$order->needs_payment() || !$gateway->is_available()) {
                return new \WP_Error('not_payable', 'Це замовлення не можна оплатити онлайн.', ['status' => 409]);
            }
            if ($order->has_status('failed')) {
                $order->update_status('pending', 'Покупець повторює оплату.');
            }
            try {
                $redirect = $gateway->startPayment($order);
            } catch (\RuntimeException $error) {
                $order->add_order_note('Не вдалося створити платіж: ' . $error->getMessage());
                return new \WP_Error('provider_unavailable', 'Платіжний сервіс зараз недоступний. Спробуйте трохи згодом.', ['status' => 502]);
            }
        }
        $fresh = wc_get_order($id);
        if (!$this->matchesOrder($fresh, $id, $key)) {
            return new \WP_Error('not_found', 'Замовлення не знайдено.', ['status' => 404]);
        }
        $view = $this->payments->view($fresh) + ['redirect' => $redirect];
        // This is optional order-result data, never a new payment or provider action.
        if ($action === 'sync' && $request->get_param('include_analytics_receipt') === true
            && $fresh->get_type() === 'shop_order' && $view['test'] === false
            && in_array($view['outcome'], ['paid', 'accepted', 'bank'], true)
            && !$fresh->has_status(['checkout-draft', 'draft', 'auto-draft', 'trash', 'refunded', 'failed', 'cancelled'])) {
            $receipt = AnalyticsReceipt::forOrder($fresh);
            if ($receipt !== null) {
                $view['analyticsReceipt'] = $receipt;
            }
        }
        return $this->noStore(new \WP_REST_Response($view));
    }

    private function matchesOrder(mixed $order, int $id, string $key): bool
    {
        return $order instanceof \WC_Order && $id > 0 && $order->get_id() === $id
            && $key !== '' && hash_equals($order->get_order_key(), $key);
    }

    public function callback(\WP_REST_Request $request): \WP_REST_Response|\WP_Error
    {
        $gateway = $this->payments->gatewayFor((string) $request['provider']);
        $found = $gateway?->provider->callback($request->get_body(), ['x-sign' => (string) $request->get_header('x-sign'), 'signature' => (string) $request->get_header('signature')]);
        $order = $found ? wc_get_order($found['order']) : null;
        if (!$order instanceof \WC_Order || $order->get_payment_method() !== $gateway->id) {
            return new \WP_Error('invalid_callback', 'Invalid callback.', ['status' => 400]);
        }
        $this->payments->sync($order, $found['reference']);
        return $this->noStore(new \WP_REST_Response(['received' => true]));
    }

    private function noStore(\WP_REST_Response $response): \WP_REST_Response
    {
        $response->header('Cache-Control', 'no-store');
        return $response;
    }
}
