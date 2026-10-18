<?php
declare(strict_types=1);
namespace BabyKangaroo\Contact;

defined('ABSPATH') || exit;

/**
 * Attempts per action and visitor in transients. The visitor IP is only ever stored as a salted hash
 * (as in Product Analytics); nothing is kept after the window.
 */
final class RateLimiter
{
    /** @var array<string, array{0: int, 1: int}> action => [attempts, window in seconds] */
    private const LIMITS = [
        'submit' => [5, 3600],
        'upload' => [200, 3600],
    ];

    public function blocked(string $action, string $ip): bool
    {
        return (int) get_transient($this->name($action, $ip)) >= self::LIMITS[$action][0];
    }

    public function hit(string $action, string $ip): void
    {
        $name = $this->name($action, $ip);
        set_transient($name, (int) get_transient($name) + 1, self::LIMITS[$action][1]);
    }

    private function name(string $action, string $ip): string
    {
        return 'bk_contact_' . $action . '_' . substr(hash_hmac('sha256', $ip !== '' ? $ip : 'unknown', wp_salt('nonce')), 0, 32);
    }
}
