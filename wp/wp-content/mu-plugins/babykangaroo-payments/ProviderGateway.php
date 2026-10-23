<?php
declare(strict_types=1);
namespace BabyKangaroo\Payments;

defined('ABSPATH') || exit;

/**
 * WooCommerce gateway around one Provider (id bk_<provider>). Checkout (Store API) calls
 * process_payment(), which starts a payment attempt and sends the customer to the provider's page.
 */
final class ProviderGateway extends \WC_Payment_Gateway
{
    public const PREFIX = 'bk_';
    public const REFERENCE_META = '_bk_payment_reference';

    public function __construct(public readonly Provider $provider)
    {
        $this->id = self::PREFIX . $provider->id();
        $this->method_title = $provider->name();
        $this->method_description = 'Оплата на захищеній сторінці платіжного сервісу; статус замовлення оновлюється автоматично.';
        $this->has_fields = false;
        $this->supports = $provider instanceof Refunds ? ['products', 'refunds'] : ['products'];
        $this->init_form_fields();
        $this->init_settings();
        $this->title = (string) $this->get_option('title');
        $this->description = (string) $this->get_option('description');
        $provider->configure($this->settings);
        add_action('woocommerce_update_options_payment_gateways_' . $this->id, [$this, 'process_admin_options']);
    }

    public function init_form_fields(): void
    {
        $defaults = $this->provider->defaults();
        $this->form_fields = [
            'enabled' => ['title' => 'Увімкнено', 'type' => 'checkbox', 'label' => 'Приймати оплату через ' . $this->provider->name(), 'default' => 'no'],
            'testmode' => ['title' => 'Тестовий режим', 'type' => 'checkbox', 'label' => 'Тестові платежі (гроші не списуються)', 'default' => 'yes'],
            'title' => ['title' => 'Назва на сайті', 'type' => 'text', 'default' => $defaults['title']],
            'description' => ['title' => 'Опис на сайті', 'type' => 'textarea', 'default' => $defaults['description']],
        ] + $this->provider->fields();
    }

    public function process_admin_options(): bool
    {
        $saved = parent::process_admin_options();
        $this->init_settings();
        $this->provider->configure($this->settings);
        return $saved;
    }

    public function is_available(): bool
    {
        return parent::is_available() && $this->provider->ready();
    }

    public function testMode(): bool
    {
        return $this->get_option('testmode') === 'yes';
    }

    /** @return array{result: string, redirect?: string} */
    public function process_payment($order_id): array
    {
        $order = wc_get_order($order_id);
        if (!$order instanceof \WC_Order) {
            return ['result' => 'failure'];
        }
        try {
            return ['result' => 'success', 'redirect' => $this->startPayment($order)];
        } catch (\RuntimeException $error) {
            $order->add_order_note('Не вдалося створити платіж: ' . $error->getMessage());
            wc_add_notice('Платіжний сервіс зараз недоступний. Спробуйте ще раз або оберіть інший спосіб оплати.', 'error');
            return ['result' => 'failure'];
        }
    }

    /** Order → Refund with "Refund via …": returns the money of the paid attempt through the provider. */
    public function process_refund($order_id, $amount = null, $reason = ''): bool|\WP_Error
    {
        $order = wc_get_order($order_id);
        $refund = $order instanceof \WC_Order ? ($order->get_refunds()[0] ?? null) : null; // WooCommerce creates it first
        // The paid attempt: payment_complete() stores it as the transaction id.
        $reference = $order instanceof \WC_Order ? ((string) $order->get_transaction_id() ?: (string) $order->get_meta(self::REFERENCE_META)) : '';
        if (!$this->provider instanceof Refunds || !$refund instanceof \WC_Order_Refund || $reference === '') {
            return new \WP_Error('bk_refund', 'Повернення через платіжний сервіс недоступне для цього замовлення.');
        }
        $kopecks = (int) round((float) $amount * 100);
        try {
            $this->provider->refund($order, $reference, $refund, $kopecks);
        } catch (\RuntimeException $error) {
            return new \WP_Error('bk_refund', $this->provider->name() . ': ' . $error->getMessage());
        }
        $order->add_order_note(sprintf('%s: повернення %s грн надіслано%s.', $this->provider->name(), wc_format_decimal($amount, 2), $reason !== '' ? ' (' . $reason . ')' : ''));
        return true;
    }

    /** Starts a new attempt (first payment or retry) and returns the payment page URL. */
    public function startPayment(\WC_Order $order): string
    {
        $urls = new StorefrontUrls();
        $charge = $this->provider->start($order, $urls->paymentReturn($order), $urls->callback($this->provider));
        $order->update_meta_data(self::REFERENCE_META, $charge->reference);
        $order->add_order_note(sprintf('%s: створено платіж %s%s.', $this->provider->name(), $charge->reference, $this->testMode() ? ' (тестовий режим)' : ''));
        $order->save();
        return $charge->url;
    }
}
