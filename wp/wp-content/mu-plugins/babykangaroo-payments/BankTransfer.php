<?php
declare(strict_types=1);
namespace BabyKangaroo\Payments;

defined('ABSPATH') || exit;

/**
 * Bank transfer (WooCommerce "Direct bank transfer", id bacs). The details are entered in
 * WooCommerce → Settings → Payments → Direct bank transfer; the "Sort code" field holds the
 * ЄДРПОУ / РНОКПП and "BIC / Swift" the МФО, so they are relabelled for Ukraine (settings, emails and the
 * storefront alike). The storefront also turns the first account into an NBU payment QR code.
 */
final class BankTransfer
{
    public const GATEWAY = 'bacs';

    public function register(): void
    {
        add_filter('woocommerce_get_bacs_locale', static function (array $locale): array {
            $locale['UA'] = ['sortcode' => ['label' => 'ЄДРПОУ / РНОКПП'], 'iban' => ['label' => 'IBAN'], 'bic' => ['label' => 'МФО']];
            return $locale;
        });
    }

    /**
     * Accounts for the storefront's /rekvizyty page (owner decision 2026-10-23, as on maruderm): public but noindex,
     * and only while bank transfer is offered at checkout.
     * @return list<array<string, string>>
     */
    public function publicAccounts(): array
    {
        $gateway = WC()->payment_gateways()->payment_gateways()[self::GATEWAY] ?? null;
        return $gateway && $gateway->enabled === 'yes' ? $this->accounts() : [];
    }

    /** @return list<array<string, string>> Accounts shown on the storefront's bank details page. */
    public function accounts(?\WC_Order $order = null): array
    {
        $accounts = apply_filters('woocommerce_bacs_accounts', (array) get_option('woocommerce_bacs_accounts', []), $order?->get_id() ?? 0);
        $result = [];
        foreach ($accounts as $account) {
            $account = array_map(static fn ($value): string => trim(wp_strip_all_tags((string) $value)), (array) $account);
            $row = [
                'recipient' => $account['account_name'] ?? '',
                'iban' => $account['iban'] ?? '',
                'taxId' => $account['sort_code'] ?? '',
                'bank' => $account['bank_name'] ?? '',
                'mfo' => $account['bic'] ?? '',
            ];
            if ($row['iban'] !== '' || ($account['account_number'] ?? '') !== '') {
                $row['iban'] = $row['iban'] ?: $account['account_number'];
                $result[] = $row;
            }
        }
        return $result;
    }
}
