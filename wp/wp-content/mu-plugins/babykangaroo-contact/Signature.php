<?php
declare(strict_types=1);
namespace BabyKangaroo\Contact;

defined('ABSPATH') || exit;

/**
 * Contact endpoints answer only the storefront server, signed with the shared preview secret (as the account
 * endpoints): HMAC-SHA256 of "<unix time>.<signed text>" in X-BabyKangaroo-Signature, time in X-BabyKangaroo-Time.
 * JSON requests sign the raw body; chunk uploads sign "<meta JSON>.<sha256 of the chunk>".
 */
final class Signature
{
    private const SECRET_OPTION = 'babykangaroo_preview_secret';
    private const MAX_AGE = 300;

    public function validJson(\WP_REST_Request $request): bool
    {
        return $this->check($request, $request->get_body());
    }

    public function validUpload(\WP_REST_Request $request): bool
    {
        $file = $request->get_file_params()['chunk'] ?? null;
        if (!is_array($file) || ($file['error'] ?? 1) !== UPLOAD_ERR_OK || !is_uploaded_file((string) $file['tmp_name'])) {
            return false;
        }
        $hash = hash_file('sha256', (string) $file['tmp_name']);
        return is_string($hash) && $this->check($request, (string) $request->get_param('meta') . '.' . $hash);
    }

    private function check(\WP_REST_Request $request, string $signed): bool
    {
        $secret = (string) get_option(self::SECRET_OPTION, '');
        $time = (string) $request->get_header('x_babykangaroo_time');
        $signature = (string) $request->get_header('x_babykangaroo_signature');
        if ($secret === '' || $signature === '' || !ctype_digit($time) || abs(time() - (int) $time) > self::MAX_AGE) {
            return false;
        }
        return hash_equals(hash_hmac('sha256', $time . '.' . $signed, $secret), $signature);
    }
}
