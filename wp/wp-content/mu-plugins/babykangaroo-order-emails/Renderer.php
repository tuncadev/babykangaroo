<?php
declare(strict_types=1);
namespace BabyKangaroo\OrderEmails;
defined('ABSPATH') || exit;

/** Layout and copy adapted from the approved html/src/components/emails reference, 2026-10-27. */
final class Renderer
{
    private string $currency = 'UAH';

    public function copy(\WC_Order $order, \WC_Email $email): array
    {
        $id = match ($email->id) {
            'babykangaroo_shipped' => 'shipped',
            'customer_completed_order' => 'completed',
            'customer_cancelled_order' => 'cancelled',
            'customer_failed_order' => 'failed',
            'customer_refunded_order', 'customer_partially_refunded_order' => 'refunded',
            'customer_on_hold_order', 'customer_invoice' => 'awaiting-payment',
            default => $order->get_payment_method() === 'cod' ? 'received' : 'processing',
        };
        $copies = json_decode((string) file_get_contents(__DIR__ . '/copy.json'), true);
        $copy = $copies[$id];
        // On-hold can mean a payment mismatch or manual review. Never invite a second charge there.
        if ($id === 'awaiting-payment' && $order->has_status('on-hold') && $order->get_payment_method() !== 'bacs') {
            $copy['heading'] = 'Перевіряємо ваше замовлення';
            $copy['statusNote'] = 'Замовлення очікує перевірки. Повторно оплачувати його зараз не потрібно.';
            $copy['intro'] = 'Замовлення тимчасово призупинено для перевірки. Якщо оплата вже списалася, не повторюйте її: напишіть нам номер замовлення.';
            $copy['button'] = 'Переглянути замовлення';
            $copy['subject'] = 'Перевіряємо замовлення №{order_number} — BabyKangaroo';
        } elseif ($id === 'awaiting-payment' && $order->get_payment_method() === 'bacs' && !$order->is_paid()) {
            $copy['intro'] = 'Очікуємо банківський переказ за вашим замовленням. Реквізити та призначення платежу наведено нижче й на сторінці замовлення.';
            $copy['button'] = 'Переглянути реквізити';
        } elseif ($id === 'awaiting-payment' && !$order->needs_payment()) {
            $copy = $copies[match ($order->get_status()) {
                'completed' => 'completed', 'cancelled' => 'cancelled', 'refunded' => 'refunded',
                'shipped' => 'shipped', 'processing' => 'processing', default => 'received',
            }];
        }
        if ($id === 'refunded') {
            $copy['intro'] = 'У замовленні зареєстровано повернення на суму, зазначену нижче. Цей запис сам по собі не підтверджує зарахування грошей банком.';
        }
        return $copy;
    }

    public function subject(\WC_Order $order, \WC_Email $email): string
    {
        return str_replace('{order_number}', $order->get_order_number(), $this->copy($order, $email)['subject']);
    }

    public function money(float|int|string $amount): string
    {
        return trim(html_entity_decode(wp_strip_all_tags(wc_price((float) $amount, ['currency' => $this->currency])), ENT_QUOTES, 'UTF-8'));
    }

    public function render(\WC_Order $order, \WC_Email $email, $refund = false): string
    {
        $this->currency = $order->get_currency();
        $copy = $this->copy($order, $email);
        $subject = $this->subject($order, $email);
        $details = (new \BabyKangaroo\Business\Details())->get();
        $shop = ['url' => (new \BabyKangaroo\Payments\StorefrontUrls())->base(), 'email' => $details['email']];
        $access = (new Access())->url($order);
        $shipment = apply_filters('babykangaroo_order_shipment', ['ttn' => '', 'eta' => ''], $order);
        $ttn = (string) ($shipment['ttn'] ?? '');
        if ($copy['id'] === 'shipped' && $ttn === '') { $copy['button'] = 'Переглянути замовлення'; $copy['action'] = ''; }
        $items = [];
        foreach ($order->get_items() as $item) {
            if (!$item instanceof \WC_Order_Item_Product) { continue; }
            $options = [];
            foreach ($item->get_formatted_meta_data('_', true) as $meta) {
                $options[] = wp_strip_all_tags($meta->display_key . ': ' . $meta->display_value);
            }
            $items[] = ['name' => $item->get_name(), 'options' => implode(' · ', $options), 'quantity' => $item->get_quantity(), 'formattedTotal' => $order->get_formatted_line_subtotal($item)];
        }
        $paid = $order->get_date_paid() !== null;
        $paymentStatus = match (true) {
            $copy['id'] === 'refunded' => 'Повернення зареєстровано',
            $order->has_status('cancelled') => 'Замовлення скасовано',
            $paid => 'Оплату отримано',
            $order->get_payment_method() === 'cod' => 'Оплата при отриманні',
            $order->has_status('on-hold') && $order->get_payment_method() !== 'bacs' => 'Оплата потребує перевірки',
            default => 'Оплату ще не підтверджено',
        };
        $copy['payment'] = $order->get_payment_method_title();
        $copy['paymentStatus'] = $paymentStatus;
        $data = [
            'number' => $order->get_order_number(), 'date' => $order->get_date_created()?->date('d.m.Y') ?? '',
            'greeting' => $order->get_billing_first_name(),
            'recipient' => trim($order->get_shipping_first_name() . ' ' . $order->get_shipping_last_name()) ?: trim($order->get_billing_first_name() . ' ' . $order->get_billing_last_name()),
            'delivery' => $order->get_shipping_method(),
            'city' => $order->get_shipping_city() ?: $order->get_billing_city(),
            'address' => trim(($order->get_shipping_address_1() ?: $order->get_billing_address_1()) . ' ' . $order->get_shipping_address_2()),
            'url' => $access, 'paymentUrl' => $access,
            'trackingUrl' => $ttn !== '' ? \BabyKangaroo\NovaPoshta\Shipment::trackingUrl($ttn) : $access,
            'ttn' => $ttn !== '' ? $ttn : 'Ще не додано', 'items' => $items,
            'refund' => $refund instanceof \WC_Order_Refund ? $refund->get_amount() : $order->get_total_refunded(),
        ];
        $totals = $order->get_order_item_totals();
        if (isset($totals['shipping']) && (float) $order->get_shipping_total() === 0.0) {
            $totals['shipping']['value'] = 'Безкоштовно';
        }
        $bankAccounts = $order->get_payment_method() === 'bacs' && !$paid && !$order->has_status(['cancelled', 'refunded'])
            ? (new \BabyKangaroo\Payments\BankTransfer())->accounts($order) : [];
        ob_start();
        require __DIR__ . '/templates/document.php';
        return (string) ob_get_clean();
    }
}
