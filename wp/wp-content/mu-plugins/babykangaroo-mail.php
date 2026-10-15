<?php
/**
 * Plugin Name: BabyKangaroo Mail
 * Description: Sends WordPress and WooCommerce email through the shop mailbox's SMTP (shop@babykangaroo.shop on adm.tools).
 *
 * Settings are wp-config constants written by deploy/setup-server.sh from wp/.env (WP_SENDER_HOST, WP_SENDER_SMTP,
 * WP_SENDER_EMAIL, WP_SENDER_PASSWORD). Inactive without them, so local development keeps PHP mail.
 * The sender is always the authenticated mailbox with the shop name.
 */
if (!defined('ABSPATH')) {
    exit;
}
if (!defined('BK_SMTP_HOST') || !defined('BK_SMTP_USER') || !defined('BK_SMTP_PASSWORD') || !is_email(BK_SMTP_USER) || BK_SMTP_PASSWORD === '') {
    return;
}

const BK_MAIL_FROM_NAME = 'BabyKangaroo';

add_action('phpmailer_init', static function ($mailer): void {
    $port = defined('BK_SMTP_PORT') ? (int) BK_SMTP_PORT : 465;
    $mailer->isSMTP();
    $mailer->Host = BK_SMTP_HOST;
    $mailer->Port = $port;
    $mailer->SMTPSecure = $port === 465 ? 'ssl' : 'tls';
    $mailer->SMTPAuth = true;
    $mailer->Username = BK_SMTP_USER;
    $mailer->Password = BK_SMTP_PASSWORD;
    $mailer->setFrom(BK_SMTP_USER, BK_MAIL_FROM_NAME, false);
});
add_filter('wp_mail_from', static fn (): string => BK_SMTP_USER, 999);
add_filter('wp_mail_from_name', static fn (): string => BK_MAIL_FROM_NAME, 999);
add_filter('woocommerce_email_from_address', static fn (): string => BK_SMTP_USER, 999);
add_filter('woocommerce_email_from_name', static fn (): string => BK_MAIL_FROM_NAME, 999);
