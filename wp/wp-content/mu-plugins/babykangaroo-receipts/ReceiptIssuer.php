<?php
declare(strict_types=1);
namespace BabyKangaroo\Receipts;

defined('ABSPATH') || exit;

/**
 * Sends an order's sale receipt to Vchasno.Kasa once and records the outcome on the order: the receipt code
 * and link in a note, or the problem — noted once per distinct message, and marked as stopped when it needs a
 * manual fix (the automatic checks then skip the order; the manual order action clears the mark).
 */
final class ReceiptIssuer
{
    public const META_RECEIPT = '_bk_fiscal_receipt';
    public const META_STOP = '_bk_fiscal_stop';
    private const META_ERROR = '_bk_fiscal_error';

    public function __construct(private readonly VchasnoKasa $kasa)
    {
    }

    public function ready(): bool
    {
        return $this->kasa->ready();
    }

    public static function issued(\WC_Order $order): bool
    {
        return $order->get_meta(self::META_RECEIPT) !== '';
    }

    /** @return bool True when the order has its receipt (now or before). */
    public function issue(\WC_Order $order, SaleReceipt $receipt, string $reason): bool
    {
        if (self::issued($order)) {
            return true;
        }
        $task = $receipt->task($order);
        if ($task === null) {
            $this->fail($order, 'рядки чека не збігаються з сумою замовлення — видайте чек вручну у Вчасно.Каса.', true);
            return false;
        }
        try {
            $response = $this->kasa->execute($task);
        } catch (\RuntimeException $error) {
            $this->fail($order, 'сервіс недоступний (' . $error->getMessage() . '), повторимо пізніше.', false);
            return false;
        }
        $info = (array) ($response['info'] ?? []);
        if ((int) ($response['res'] ?? -1) !== 0 || empty($info['doccode'])) {
            $stop = (int) ($response['res_action'] ?? 0) === 3;
            $this->fail($order, sprintf('помилка %s: %s%s', (string) ($response['res'] ?? '?'), (string) ($response['errortxt'] ?? ''), $stop ? ' — потрібне ручне виправлення.' : ', повторимо пізніше.'), $stop);
            return false;
        }
        $order->update_meta_data(self::META_RECEIPT, (string) $info['doccode']);
        $order->delete_meta_data(self::META_ERROR);
        $order->add_order_note(sprintf('Вчасно.Каса: фіскальний чек %s видано (%s). %s', (string) $info['doccode'], $reason, (string) ($info['qr'] ?? '')));
        $order->save();
        return true;
    }

    public function fail(\WC_Order $order, string $message, bool $stop): void
    {
        if ($stop) {
            $order->update_meta_data(self::META_STOP, '1');
        }
        // One note per distinct problem, not one every 15 minutes.
        if ($order->get_meta(self::META_ERROR) !== $message) {
            $order->update_meta_data(self::META_ERROR, $message);
            $order->add_order_note('Вчасно.Каса: ' . $message);
        }
        $order->save();
    }
}
