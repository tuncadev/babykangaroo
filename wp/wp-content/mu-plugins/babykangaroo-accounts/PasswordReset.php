<?php
declare(strict_types=1);
namespace BabyKangaroo\Accounts;

defined('ABSPATH') || exit;

/**
 * Password reset with WordPress's own reset keys (single use, 24 h). The link opens the storefront sign-in page,
 * which shows the new-password form; WordPress itself is not public.
 */
final class PasswordReset
{
    public function __construct(private readonly Sessions $sessions)
    {
    }

    public function send(\WP_User $user): bool
    {
        $key = get_password_reset_key($user);
        if (is_wp_error($key)) {
            return false;
        }
        $link = $this->storefront() . '/account/login?' . http_build_query(['reset' => $key, 'login' => $user->user_login], '', '&', PHP_QUERY_RFC3986);
        $name = trim((string) get_user_meta($user->ID, 'first_name', true));
        $message = implode("\n\n", [
            $name !== '' ? "Вітаємо, {$name}!" : 'Вітаємо!',
            'Ви попросили змінити пароль до особистого кабінету BabyKangaroo. Щоб задати новий пароль, відкрийте посилання:',
            $link,
            'Посилання діє 24 години і спрацює лише один раз. Якщо ви не просили змінити пароль, просто проігноруйте цей лист — пароль залишиться попереднім.',
            "З турботою,\nBabyKangaroo — магазин дитячих меблів",
        ]);
        return wp_mail($user->user_email, 'Відновлення пароля — BabyKangaroo', $message);
    }

    public function check(string $login, string $key): \WP_User|\WP_Error
    {
        $user = check_password_reset_key($key, $login);
        if (!$user instanceof \WP_User || !Customers::allowed($user)) {
            return new \WP_Error('reset_expired', 'Посилання застаріло або вже використане. Надішліть нове.', ['status' => 400]);
        }
        return $user;
    }

    /** Sets the new password and signs out every other device. */
    public function complete(\WP_User $user, string $password): void
    {
        reset_password($user, $password);
        $this->sessions->destroyAll($user);
    }

    private function storefront(): string
    {
        $options = get_option('babykangaroo_settings', []);
        $url = is_array($options) ? (string) ($options['frontend_url'] ?? '') : '';
        return untrailingslashit($url !== '' ? $url : home_url());
    }
}
