<?php
declare(strict_types=1);
namespace BabyKangaroo\Payments;

defined('ABSPATH') || exit;

/**
 * Ukrainian deliveries go to a Nova Poshta branch, parcel locker or courier address: the storefront
 * collects city and branch/street, not oblast or postcode, so WooCommerce must not require them.
 */
final class CheckoutAddress
{
    public function register(): void
    {
        add_filter('woocommerce_get_country_locale', static function (array $locale): array {
            $locale['UA']['state']['required'] = false;
            $locale['UA']['postcode']['required'] = false;
            return $locale;
        });
    }
}
