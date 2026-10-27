<?php
declare(strict_types=1);
namespace BabyKangaroo\OrderEmails;
defined('ABSPATH') || exit;

/** Native WooCommerce events remain responsible for recipients, queuing and refund notifications. */
final class Module
{
    public const IDS = ['customer_processing_order', 'customer_on_hold_order', 'customer_completed_order', 'customer_cancelled_order', 'customer_failed_order', 'customer_refunded_order', 'customer_partially_refunded_order', 'customer_invoice', 'babykangaroo_shipped'];

    public function register(): void
    {
        (new Access())->register();
        add_filter('woocommerce_email_actions', static fn (array $actions): array => array_values(array_unique(array_merge($actions, [
            'woocommerce_order_status_failed_to_cancelled', 'woocommerce_order_status_shipped_to_cancelled',
        ]))));
        add_filter('woocommerce_locate_template', static function (string $located, string $name): string {
            $names = ['customer-processing-order', 'customer-on-hold-order', 'customer-completed-order', 'customer-cancelled-order', 'customer-failed-order', 'customer-refunded-order', 'customer-invoice'];
            return in_array($name, array_map(static fn ($value) => 'emails/' . $value . '.php', $names), true)
                ? __DIR__ . '/templates/order.php' : $located;
        }, 20, 2);
        add_filter('woocommerce_email_classes', static function (array $emails): array {
            foreach ($emails as $email) {
                if (!in_array($email->id, self::IDS, true)) { continue; }
                $email->email_type = 'html';
                // Enable cancellation by default; preserve an explicitly saved merchant preference.
                if ($email->id === 'customer_cancelled_order' && !array_key_exists('enabled', (array) get_option('woocommerce_customer_cancelled_order_settings', []))) {
                    $email->enabled = 'yes';
                }
                if ($email->id === 'customer_cancelled_order') {
                    foreach (['pending', 'failed', 'shipped'] as $status) {
                        add_action('woocommerce_order_status_' . $status . '_to_cancelled_notification', [$email, 'trigger'], 10, 2);
                    }
                }
            }
            return $emails;
        }, 30);
        foreach (self::IDS as $id) {
            add_filter('woocommerce_email_subject_' . $id, static function (string $subject, $order, $email): string {
                return $order instanceof \WC_Order ? (new Renderer())->subject($order, $email) : $subject;
            }, 20, 3);
        }
        add_filter('babykangaroo_shipped_email_html', static fn ($content, \WC_Order $order, \WC_Email $email): string => (new Renderer())->render($order, $email), 10, 3);
        add_filter('woocommerce_email_headers', static function (string $headers, string $id): string {
            if (!in_array($id, self::IDS, true) || stripos($headers, 'Reply-To:') !== false) { return $headers; }
            $shop = (new \BabyKangaroo\Business\Details())->get();
            return is_email($shop['email']) ? $headers . 'Reply-To: BabyKangaroo <' . $shop['email'] . ">\r\n" : $headers;
        }, 20, 2);
    }
}
