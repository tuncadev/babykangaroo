<?php
declare(strict_types=1);
namespace BabyKangaroo\Payments;

defined('ABSPATH') || exit;

final class Money
{
    /** Order total in kopecks, the unit every provider API uses. */
    public static function kopecks(\WC_Order $order): int
    {
        return (int) round((float) $order->get_total() * 100);
    }
}
