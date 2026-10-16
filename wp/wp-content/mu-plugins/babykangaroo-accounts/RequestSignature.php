<?php
declare(strict_types=1);
namespace BabyKangaroo\Accounts;

defined('ABSPATH') || exit;

/**
 * Account endpoints answer only the storefront server: it signs "<unix time>.<raw body>" with the shared preview
 * secret (HMAC-SHA256 in X-BabyKangaroo-Signature, time in X-BabyKangaroo-Time). Old requests cannot be replayed.
 */
final class RequestSignature
{
    private const SECRET_OPTION = 'babykangaroo_preview_secret';
    private const MAX_AGE = 300;

    public function valid(\WP_REST_Request $request): bool
    {
        $secret = (string) get_option(self::SECRET_OPTION, '');
        $time = (string) $request->get_header('x_babykangaroo_time');
        $signature = (string) $request->get_header('x_babykangaroo_signature');
        if ($secret === '' || $signature === '' || !ctype_digit($time) || abs(time() - (int) $time) > self::MAX_AGE) {
            return false;
        }
        return hash_equals(hash_hmac('sha256', $time . '.' . $request->get_body(), $secret), $signature);
    }
}
