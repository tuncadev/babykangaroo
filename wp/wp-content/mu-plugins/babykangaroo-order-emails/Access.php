<?php
declare(strict_types=1);
namespace BabyKangaroo\OrderEmails;
defined('ABSPATH') || exit;

/** Email links disclose no WooCommerce order key. Changing the key or salts revokes the link. */
final class Access
{
    public function url(\WC_Order $order): string
    {
        $payload = $order->get_id() . '.' . (time() + 30 * DAY_IN_SECONDS);
        $token = $payload . '.' . $this->signature($payload, $order);
        return (new \BabyKangaroo\Payments\StorefrontUrls())->base() . '/api/orders/email?token=' . rawurlencode($token);
    }

    private function signature(string $payload, \WC_Order $order): string
    {
        return hash_hmac('sha256', 'order-email.' . $payload . '.' . $order->get_order_key(), wp_salt('auth'));
    }

    public function register(): void
    {
        add_action('rest_api_init', function (): void {
            foreach (['access', 'view'] as $action) {
                register_rest_route('babykangaroo/v1', '/order-emails/' . $action, [
                    'methods' => 'POST', 'callback' => [$this, $action],
                    'permission_callback' => static fn (\WP_REST_Request $request): bool => (new \BabyKangaroo\Accounts\RequestSignature())->valid($request),
                ]);
            }
        });
    }

    public function access(\WP_REST_Request $request): \WP_REST_Response|\WP_Error
    {
        $token = (string) $request->get_param('token');
        if (!preg_match('/^(\d{1,12})\.(\d{10})\.([a-f0-9]{64})$/D', $token, $parts) || (int) $parts[2] < time()) {
            return $this->missing();
        }
        $order = wc_get_order((int) $parts[1]);
        if (!$order instanceof \WC_Order || !hash_equals($this->signature($parts[1] . '.' . $parts[2], $order), $parts[3])) {
            return $this->missing();
        }
        return $this->response(['reference' => $order->get_id() . '.' . $order->get_order_key()]);
    }

    public function view(\WP_REST_Request $request): \WP_REST_Response|\WP_Error
    {
        $order = wc_get_order((int) $request->get_param('order'));
        $key = (string) $request->get_param('key');
        if (!$order instanceof \WC_Order || $key === '' || !hash_equals($order->get_order_key(), $key)) { return $this->missing(); }
        $details = (new \BabyKangaroo\Accounts\Orders())->detail($order);
        // Custom shipped status counts as paid in Woo reports, even for unpaid COD parcels.
        $details['paid'] = $order->get_date_paid() !== null;
        return $this->response($details);
    }

    private function missing(): \WP_Error
    {
        return new \WP_Error('order_link_invalid', 'Посилання недійсне або термін його дії минув. Напишіть нам через сторінку контактів.', ['status' => 404]);
    }

    private function response(array $data): \WP_REST_Response
    {
        $response = new \WP_REST_Response($data);
        $response->header('Cache-Control', 'private, no-store');
        return $response;
    }
}
