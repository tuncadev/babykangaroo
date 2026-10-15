<?php
declare(strict_types=1);
namespace BabyKangaroo\Payments;

defined('ABSPATH') || exit;

/**
 * Payment URLs live on the storefront (WordPress itself is not public): the customer returns to the
 * storefront, and provider callbacks reach WordPress through the storefront's /api/payments routes.
 * The storefront address is the theme setting "Frontend URL" (babykangaroo_settings.frontend_url).
 */
final class StorefrontUrls
{
    public function base(): string
    {
        $options = get_option('babykangaroo_settings', []);
        $url = is_array($options) ? (string) ($options['frontend_url'] ?? '') : '';
        return untrailingslashit($url !== '' ? $url : home_url());
    }

    public function paymentReturn(\WC_Order $order): string
    {
        return $this->base() . '/api/payments/return?order=' . $order->get_id();
    }

    public function callback(Provider $provider): string
    {
        return $this->base() . '/api/payments/' . $provider->id() . '/callback';
    }
}
