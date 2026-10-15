<?php
/**
 * Plugin Name: BabyKangaroo Mail
 * Description: Sends WordPress and WooCommerce email through Gmail SMTP (owner decision 2026-10-15).
 *
 * Credentials are wp-config constants written by deploy/setup-server.sh from wp/.env (GMAIL_USER, GMAIL_APP_PASSWORD).
 * Inactive without them, so local development keeps PHP mail. Gmail only sends as the authenticated address,
 * so the sender is always BK_SMTP_USER with the shop name.
 */
if (!defined('ABSPATH')) {
    exit;
}
if (!defined('BK_SMTP_USER') || !defined('BK_SMTP_PASSWORD') || !is_email(BK_SMTP_USER) || BK_SMTP_PASSWORD === '') {
    return;
}

const BK_MAIL_FROM_NAME = 'BabyKangaroo';

add_action('phpmailer_init', static function ($mailer): void {
    $mailer->isSMTP();
    $mailer->Host = 'smtp.gmail.com';
    $mailer->Port = 587;
    $mailer->SMTPSecure = 'tls';
    $mailer->SMTPAuth = true;
    $mailer->Username = BK_SMTP_USER;
    $mailer->Password = BK_SMTP_PASSWORD;
    $mailer->setFrom(BK_SMTP_USER, BK_MAIL_FROM_NAME, false);
});
add_filter('wp_mail_from', static fn (): string => BK_SMTP_USER, 999);
add_filter('wp_mail_from_name', static fn (): string => BK_MAIL_FROM_NAME, 999);
add_filter('woocommerce_email_from_address', static fn (): string => BK_SMTP_USER, 999);
add_filter('woocommerce_email_from_name', static fn (): string => BK_MAIL_FROM_NAME, 999);
