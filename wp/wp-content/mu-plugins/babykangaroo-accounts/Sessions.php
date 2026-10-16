<?php
declare(strict_types=1);
namespace BabyKangaroo\Accounts;

defined('ABSPATH') || exit;

/**
 * Storefront sessions are ordinary WordPress session tokens (WP_Session_Tokens, hashed in user meta), so they
 * expire, can be revoked by a password change and show up in WordPress's own session tools.
 * The storefront keeps "<user id>.<token>" in an HttpOnly cookie.
 */
final class Sessions
{
    public const REMEMBER = 14 * DAY_IN_SECONDS;
    public const SHORT = 2 * DAY_IN_SECONDS;

    /** @return array{session: string, expires: int} */
    public function create(\WP_User $user, bool $remember): array
    {
        $expires = time() + ($remember ? self::REMEMBER : self::SHORT);
        $token = \WP_Session_Tokens::get_instance($user->ID)->create($expires);
        return ['session' => $user->ID . '.' . $token, 'expires' => $remember ? $expires : 0];
    }

    public function user(string $session): ?\WP_User
    {
        [$id, $token] = $this->parse($session);
        if ($id < 1 || !\WP_Session_Tokens::get_instance($id)->verify($token)) {
            return null;
        }
        $user = get_user_by('id', $id);
        return $user instanceof \WP_User && Customers::allowed($user) ? $user : null;
    }

    public function destroy(string $session): void
    {
        [$id, $token] = $this->parse($session);
        if ($id > 0) {
            \WP_Session_Tokens::get_instance($id)->destroy($token);
        }
    }

    public function destroyAll(\WP_User $user): void
    {
        \WP_Session_Tokens::get_instance($user->ID)->destroy_all();
    }

    /** @return array{0: int, 1: string} */
    private function parse(string $session): array
    {
        return preg_match('/^(\d{1,12})\.([A-Za-z0-9]{20,64})$/', $session, $match) ? [(int) $match[1], $match[2]] : [0, ''];
    }
}
