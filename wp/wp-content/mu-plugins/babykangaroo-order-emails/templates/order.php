<?php
defined('ABSPATH') || exit;
if ($order instanceof \WC_Order && $email instanceof \WC_Email) {
    echo (new \BabyKangaroo\OrderEmails\Renderer())->render($order, $email, $refund ?? false);
}
