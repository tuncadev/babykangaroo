<?php
declare(strict_types=1);
namespace BabyKangaroo\Accounts;

defined('ABSPATH') || exit;

/** WooCommerce customers as the storefront sees them. Staff accounts sign in to wp-admin only. */
final class Customers
{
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

    /** @return array<string, string|int> */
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
        ];
    }
}
