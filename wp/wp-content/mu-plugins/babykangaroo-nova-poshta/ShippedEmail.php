<?php
declare(strict_types=1);
namespace BabyKangaroo\NovaPoshta;

defined('ABSPATH') || exit;

/**
 * «Ваше замовлення в дорозі»: sent once when an order becomes «В дорозі», with the waybill and a
 * Nova Poshta tracking link. Uses the WooCommerce email header, order table and footer, so it follows
 * the store's email colours. Manage it under WooCommerce → Settings → Emails.
 */
final class ShippedEmail extends \WC_Email
{
    private const SENT_META = '_bk_shipped_email_sent';

    public function __construct()
    {
        $this->id = 'babykangaroo_shipped';
        $this->customer_email = true;
        $this->title = 'Замовлення в дорозі';
        $this->description = 'Надсилається покупцю, коли замовлення отримує статус «В дорозі» (разом із номером ТТН).';
        $this->placeholders = ['{order_number}' => ''];
        add_action('woocommerce_order_status_' . Shipment::STATUS . '_notification', [$this, 'trigger'], 10, 2);
        parent::__construct();
    }

    public function get_default_subject(): string
    {
        return 'ТТН для замовлення №{order_number} створено — BabyKangaroo';
    }

    public function get_default_heading(): string
    {
        return 'Меблі вже стрибають до вас';
    }

    public function trigger($orderId, $order = false): void
    {
        $order = $order instanceof \WC_Order ? $order : wc_get_order($orderId);
        if (!$order instanceof \WC_Order || $order->get_meta(self::SENT_META)) {
            return;
        }
        $this->object = $order;
        $this->recipient = $order->get_billing_email();
        $this->placeholders['{order_number}'] = $order->get_order_number();
        if (!$this->is_enabled() || !$this->get_recipient()) {
            return;
        }
        if ($this->send($this->get_recipient(), $this->get_subject(), $this->get_content(), $this->get_headers(), $this->get_attachments())) {
            $order->update_meta_data(self::SENT_META, time());
            $order->save_meta_data();
        }
    }

    public function get_content_html(): string
    {
        $order = $this->object;
        $custom = apply_filters('babykangaroo_shipped_email_html', null, $order, $this);
        if (is_string($custom)) { return $custom; }
        $shipment = apply_filters('babykangaroo_order_shipment', ['ttn' => '', 'eta' => ''], $order);
        ob_start();
        do_action('woocommerce_email_header', $this->get_heading(), $this);
        echo '<p>' . esc_html(sprintf('Вітаємо, %s!', $order->get_billing_first_name())) . '</p>';
        echo '<p>' . esc_html(sprintf('Для замовлення %s створено ТТН Нової пошти. Рух посилки з’явиться після приймання перевізником.', $order->get_order_number())) . '</p>';
        if ($shipment['ttn'] !== '') {
            echo '<p>Номер ТТН: <strong>' . esc_html($shipment['ttn']) . '</strong><br><a href="' . esc_url(Shipment::trackingUrl($shipment['ttn'])) . '">Відстежити посилку на сайті Нової пошти</a></p>';
        }
        if ($shipment['eta'] !== '' && ($date = date_create_immutable($shipment['eta']))) {
            echo '<p>' . esc_html('Очікувана дата доставки: ' . wp_date('j F', $date->getTimestamp())) . '</p>';
        }
        do_action('woocommerce_email_order_details', $order, false, false, $this);
        do_action('woocommerce_email_footer', $this);
        return (string) ob_get_clean();
    }

    public function get_content_plain(): string
    {
        $order = $this->object;
        $shipment = apply_filters('babykangaroo_order_shipment', ['ttn' => '', 'eta' => ''], $order);
        $lines = [sprintf('Вітаємо, %s!', $order->get_billing_first_name()), sprintf('Для замовлення %s створено ТТН Нової пошти. Рух посилки з’явиться після приймання перевізником.', $order->get_order_number())];
        if ($shipment['ttn'] !== '') {
            $lines[] = 'Номер ТТН: ' . $shipment['ttn'];
            $lines[] = 'Відстежити: ' . Shipment::trackingUrl($shipment['ttn']);
        }
        return implode("\n\n", $lines) . "\n";
    }
}
