<?php
declare(strict_types=1);
namespace BabyKangaroo\Accounts;

defined('ABSPATH') || exit;

/** WooCommerce customers as the storefront sees them. Staff accounts sign in to wp-admin only. */
final class Customers
{
    private const NEWS = '_bk_news';

    public static function allowed(\WP_User $user): bool
    {
        return !user_can($user, 'edit_posts');
    }

    /** @param array{firstName: string, lastName: string, email: string, phone: string, password: string} $input */
    public function create(array $input): \WP_User|\WP_Error
    {
        $id = wc_create_new_customer($input['email'], wc_create_new_customer_username($input['email'], [
            'first_name' => $input['firstName'], 'last_name' => $input['lastName'],
        ]), $input['password'], ['first_name' => $input['firstName'], 'last_name' => $input['lastName']]);
        if (is_wp_error($id)) {
            return $id;
        }
        $customer = new \WC_Customer($id);
        $customer->set_billing_first_name($input['firstName']);
        $customer->set_billing_last_name($input['lastName']);
        $customer->set_billing_email($input['email']);
        $customer->set_billing_phone($input['phone']);
        $customer->set_billing_country('UA');
        $customer->save();
        return get_user_by('id', $id);
    }

    /**
     * Profile changes from the account. A new email needs the current password (it is the sign-in and
     * password-reset address) and must not belong to another account.
     * @param array{firstName: string, lastName: string, phone: string, email: string, password: string} $input
     */
    public function update(\WP_User $user, array $input): \WP_User|\WP_Error
    {
        $email = strtolower($input['email']);
        if ($email !== strtolower($user->user_email)) {
            if (!is_email($email)) {
                return new \WP_Error('invalid_email', 'Перевірте email.', ['status' => 400]);
            }
            if (!wp_check_password($input['password'], $user->user_pass, $user->ID)) {
                return new \WP_Error('wrong_password', 'Щоб змінити email, введіть поточний пароль.', ['status' => 403]);
            }
            if (email_exists($email)) {
                return new \WP_Error('email_exists', 'Цей email уже використовує інший кабінет.', ['status' => 409]);
            }
            $result = wp_update_user(['ID' => $user->ID, 'user_email' => $email]);
            if (is_wp_error($result)) {
                return new \WP_Error('update_failed', 'Не вдалося змінити email.', ['status' => 500]);
            }
        }
        $customer = new \WC_Customer($user->ID);
        $customer->set_first_name($input['firstName']);
        $customer->set_last_name($input['lastName']);
        $customer->set_billing_first_name($input['firstName']);
        $customer->set_billing_last_name($input['lastName']);
        $customer->set_billing_phone($input['phone']);
        $customer->set_billing_email($email);
        $customer->save();
        clean_user_cache($user->ID);
        return get_user_by('id', $user->ID);
    }

    public function setNews(\WP_User $user, bool $news): void
    {
        update_user_meta($user->ID, self::NEWS, $news ? '1' : '0');
    }

    /**
     * Deletes the account after the password check (owner decision 2026-10-16): sign-in, addresses and
     * favourites go with the user; orders stay for accounting, detached from the account.
     */
    public function delete(\WP_User $user, string $password): true|\WP_Error
    {
        if (!wp_check_password($password, $user->user_pass, $user->ID)) {
            return new \WP_Error('wrong_password', 'Невірний пароль.', ['status' => 403]);
        }
        foreach (wc_get_orders(['customer_id' => $user->ID, 'limit' => -1, 'status' => array_keys(wc_get_order_statuses())]) as $order) {
            $order->set_customer_id(0);
            $order->add_order_note('Покупець видалив свій кабінет; замовлення збережено для обліку.');
            $order->save();
        }
        require_once ABSPATH . 'wp-admin/includes/user.php';
        return wp_delete_user($user->ID) ? true : new \WP_Error('delete_failed', 'Не вдалося видалити кабінет. Напишіть нам.', ['status' => 500]);
    }

    /** @return array<string, string|int|bool> */
    public function view(\WP_User $user): array
    {
        $customer = new \WC_Customer($user->ID);
        return [
            'id' => $user->ID,
            'email' => $user->user_email,
            'firstName' => $customer->get_first_name() ?: $customer->get_billing_first_name(),
            'lastName' => $customer->get_last_name() ?: $customer->get_billing_last_name(),
            'phone' => $customer->get_billing_phone(),
            'registered' => mysql2date('c', $user->user_registered, false),
            'news' => get_user_meta($user->ID, self::NEWS, true) === '1',
        ];
    }
}
