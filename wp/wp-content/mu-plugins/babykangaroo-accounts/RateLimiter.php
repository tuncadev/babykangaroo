<?php
declare(strict_types=1);
namespace BabyKangaroo\Accounts;

defined('ABSPATH') || exit;

/** Counts attempts per action and key (email, username or visitor IP) in transients; nothing is kept after the window. */
final class RateLimiter
{
    /** @var array<string, array{0: int, 1: int}> action => [attempts, window in seconds] */
    private const LIMITS = [
        'login_account' => [5, 900],
        'login_ip' => [20, 900],
        'register_ip' => [5, 3600],
        'reset_email' => [3, 3600],
        'reset_ip' => [10, 3600],
    ];

    public function blocked(string $action, string $key): bool
    {
        return $key !== '' && (int) get_transient($this->name($action, $key)) >= self::LIMITS[$action][0];
    }

    public function hit(string $action, string $key): void
    {
        if ($key === '') {
            return;
        }
        $name = $this->name($action, $key);
        set_transient($name, (int) get_transient($name) + 1, self::LIMITS[$action][1]);
    }

    public function clear(string $action, string $key): void
    {
        delete_transient($this->name($action, $key));
    }

    private function name(string $action, string $key): string
    {
        return 'bk_acc_' . $action . '_' . md5(strtolower($key));
    }
}
