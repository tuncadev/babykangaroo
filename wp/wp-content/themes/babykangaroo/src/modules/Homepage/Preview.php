<?php
declare(strict_types=1);
namespace BabyKangaroo\Modules\Homepage;

use BabyKangaroo\Classes\Settings;

final class Preview
{
    public const SECRET_OPTION = 'babykangaroo_preview_secret';

    public function valid(string $token): bool
    {
        $secret = (string) get_option(self::SECRET_OPTION, '');
        if (!$secret || !preg_match('/^(\d+)\.(\d+)\.([a-f0-9]{64})$/', $token, $parts)) {
            return false;
        }
        [, $expires, $user, $signature] = $parts;
        return (int) $expires > time() && (int) $expires <= time() + HOUR_IN_SECONDS
            && user_can((int) $user, 'edit_products')
            && hash_equals(hash_hmac('sha256', $expires . '.' . $user, $secret), $signature);
    }

    public function open(): void
    {
        if (!current_user_can('edit_products')) {
            wp_die('Недостатньо прав.', '', ['response' => 403]);
        }
        check_admin_referer('babykangaroo_preview');
        $url = (new Settings())->frontendUrl();
        $secret = (string) get_option(self::SECRET_OPTION, '');
        if (!$url || !$secret) {
            wp_die('Спочатку налаштуйте адресу вітрини та ключ попереднього перегляду.');
        }
        $payload = (time() + HOUR_IN_SECONDS) . '.' . get_current_user_id();
        $token = $payload . '.' . hash_hmac('sha256', $payload, $secret);
        nocache_headers();
        header('Referrer-Policy: no-referrer');
        // Destination is the administrator-configured storefront, never a request parameter.
        wp_redirect($url . '/api/preview?token=' . rawurlencode($token));
        exit;
    }
}
