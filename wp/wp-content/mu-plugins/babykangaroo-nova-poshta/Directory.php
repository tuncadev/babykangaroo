<?php
declare(strict_types=1);
namespace BabyKangaroo\NovaPoshta;

use kirillbdev\WCUkrShipping\Component\Shipping\NovaPoshtaPUDOProvider;
use kirillbdev\WCUkrShipping\DB\Repositories\CityRepository;
use kirillbdev\WCUkrShipping\DB\Repositories\WarehouseRepository;
use kirillbdev\WCUkrShipping\Dto\Shipping\PUDO;
use kirillbdev\WCUkrShipping\Dto\Shipping\SearchPUDORequestDTO;

defined('ABSPATH') || exit;

/**
 * Read-only access to WC Ukr Shipping's Nova Poshta directory (synced in its settings: "Оновити базу відділень").
 * Searches go to the plugin's repositories directly, not admin-ajax, which needs a per-user nonce.
 *
 * Packed checkout uses the same package and branch limits in the picker and final read-back. Legacy
 * address-book and weight-only directory browsing remains separate.
 */
final class Directory
{
    public const PAGE_SIZE = 20;

    // Nova Poshta area refs to WooCommerce Ukrainian states (from maruderm).
    private const AREA_STATES = [
        '71508128' => 'UA43', '71508129' => 'UA05', '7150812a' => 'UA07', '7150812b' => 'UA12', '7150812c' => 'UA14',
        '7150812d' => 'UA18', '7150812e' => 'UA21', '7150812f' => 'UA23', '71508130' => 'UA26', '71508131' => 'UA32',
        '71508132' => 'UA35', '71508133' => 'UA09', '71508134' => 'UA46', '71508135' => 'UA48', '71508136' => 'UA51',
        '71508137' => 'UA53', '71508138' => 'UA56', '71508139' => 'UA59', '7150813a' => 'UA61', '7150813b' => 'UA63',
        '7150813c' => 'UA65', '7150813d' => 'UA68', '7150813e' => 'UA71', '7150813f' => 'UA77', '71508140' => 'UA74',
    ];

    private CityRepository $cities;
    private WarehouseRepository $warehouses;

    public function __construct()
    {
        $this->cities = new CityRepository();
        $this->warehouses = new WarehouseRepository();
    }

    /** @return list<array{ref: string, name: string}> */
    public function cities(string $query): array
    {
        $found = (new NovaPoshtaPUDOProvider($this->cities, $this->warehouses))->searchCitiesByQuery($query);
        return array_map(static fn ($city): array => ['ref' => (string) $city->id, 'name' => (string) $city->nameUa], array_slice($found, 0, 15));
    }

    /**
     * @param array{weight?: float, place?: float, locker?: bool}|null $parcel
     * @return array{items: list<array{ref: string, name: string, type: string}>, hasMore: bool} Branches and parcel lockers.
     */
    public function branches(string $cityRef, string $query, int $page, ?array $parcel = null, bool $packedCheckout = false): array
    {
        if ($packedCheckout && $parcel === null) {
            return ['items' => [], 'hasMore' => false];
        }
        if (!$packedCheckout && (!$parcel || (float) ($parcel['weight'] ?? 0) <= 0)) {
            $result = (new NovaPoshtaPUDOProvider($this->cities, $this->warehouses))->searchPUDOByQuery(
                new SearchPUDORequestDTO($cityRef, $query, [PUDO::PUDO_TYPE_WAREHOUSE, PUDO::PUDO_TYPE_LOCKER], null, $page)
            );
            return [
                'items' => array_map(static fn (PUDO $pudo): array => ['ref' => (string) $pudo->id, 'name' => (string) $pudo->nameUa, 'type' => (string) $pudo->type], $result['data']),
                'hasMore' => $page * self::PAGE_SIZE < (int) $result['total'],
            ];
        }
        global $wpdb;
        $table = $wpdb->prefix . 'wc_ukr_shipping_np_warehouses';
        [$where, $values] = $packedCheckout ? self::packedWhere($parcel) : self::legacyParcelWhere($parcel);
        $where = array_merge(['city_ref = %s'], $where);
        array_unshift($values, $cityRef);
        if ($query !== '') {
            $where[] = '(`number` = %s OR description LIKE %s OR description_ru LIKE %s)';
            $like = '%' . $wpdb->esc_like($query) . '%';
            array_push($values, $query, $like, $like);
        }
        $sql = 'FROM ' . $table . ' WHERE ' . implode(' AND ', $where);
        $total = (int) $wpdb->get_var($wpdb->prepare("SELECT COUNT(*) $sql", $values));
        $rows = $wpdb->get_results($wpdb->prepare("SELECT ref, description, warehouse_type $sql ORDER BY `number` LIMIT %d OFFSET %d",
            [...$values, self::PAGE_SIZE, ($page - 1) * self::PAGE_SIZE]), ARRAY_A);
        return [
            'items' => array_map(static fn (array $row): array => ['ref' => (string) $row['ref'], 'name' => (string) $row['description'],
                'type' => (int) $row['warehouse_type'] === WCUS_WAREHOUSE_TYPE_POSHTOMAT ? PUDO::PUDO_TYPE_LOCKER : PUDO::PUDO_TYPE_WAREHOUSE], $rows ?: []),
            'hasMore' => $page * self::PAGE_SIZE < $total,
        ];
    }

    /** Whether one branch or locker (directory row) takes the parcel; the same rule as the search. */
    public function accepts(string $ref, ?array $packed): bool
    {
        if ($packed === null) {
            return false;
        }
        global $wpdb;
        [$where, $values] = self::packedWhere($packed);
        $table = $wpdb->prefix . 'wc_ukr_shipping_np_warehouses';
        return (bool) $wpdb->get_var($wpdb->prepare("SELECT COUNT(*) FROM $table WHERE ref = %s AND " . implode(' AND ', $where), [$ref, ...$values]));
    }

    /** Compatibility during the deployment window before packed checkout is enabled. */
    public function acceptsLegacy(string $ref, array $parcel): bool
    {
        if ((float) ($parcel['weight'] ?? 0) <= 0) {
            return true;
        }
        global $wpdb;
        [$where, $values] = self::legacyParcelWhere($parcel);
        $table = $wpdb->prefix . 'wc_ukr_shipping_np_warehouses';
        return (bool) $wpdb->get_var($wpdb->prepare("SELECT COUNT(*) FROM $table WHERE ref = %s AND " . implode(' AND ', $where), [$ref, ...$values]));
    }

    /** Shared checkout predicate: general envelopes by branch type, then directory-specific narrower caps. */
    private static function packedWhere(array $packed): array
    {
        $types = [];
        foreach ([
            WCUS_WAREHOUSE_TYPE_REGULAR => BranchEligibility::REGULAR,
            WCUS_WAREHOUSE_TYPE_CARGO => BranchEligibility::FREIGHT,
            WCUS_WAREHOUSE_TYPE_POSHTOMAT => BranchEligibility::LOCKER,
        ] as $type => $service) {
            if (BranchEligibility::accepts($service, $packed)) {
                $types[] = (int) $type;
            }
        }
        if (!$types) {
            return [['1=0'], []];
        }
        return [
            ['warehouse_type IN (' . implode(',', $types) . ')',
             '(place_max_weight_allowed = 0 OR place_max_weight_allowed >= %f)',
             '(total_max_weight_allowed = 0 OR total_max_weight_allowed >= %f)'],
            [$packed['piece'], max($packed['actual'], $packed['volumetric'])],
        ];
    }

    /** Weight-only non-checkout search for older directory clients. */
    private static function legacyParcelWhere(array $parcel): array
    {
        $types = [WCUS_WAREHOUSE_TYPE_REGULAR, WCUS_WAREHOUSE_TYPE_CARGO];
        if (!empty($parcel['locker'])) {
            $types[] = WCUS_WAREHOUSE_TYPE_POSHTOMAT;
        }
        $place = (float) ($parcel['place'] ?? $parcel['weight']);
        return [
            ['warehouse_type IN (' . implode(',', array_map('intval', $types)) . ')',
             '(place_max_weight_allowed = 0 OR place_max_weight_allowed >= %f)',
             '(total_max_weight_allowed = 0 OR total_max_weight_allowed >= %f)'],
            [$place, (float) $parcel['weight']],
        ];
    }

    /** @return array{ref: string, name: string, state: string}|null */
    public function city(string $ref): ?array
    {
        $city = $ref === '' ? [] : (array) $this->cities->getCityByRef($ref);
        if (!$city) {
            return null;
        }
        $name = (string) ($city['description'] ?? '');
        $state = $name === 'Київ' ? 'UA30' : (self::AREA_STATES[substr((string) ($city['area_ref'] ?? ''), 0, 8)] ?? '');
        return ['ref' => $ref, 'name' => $name, 'state' => $state];
    }

    /** @return array{ref: string, name: string}|null A branch or locker that belongs to the city. */
    public function branch(string $ref, string $cityRef): ?array
    {
        $branch = $ref === '' ? [] : (array) $this->warehouses->getWarehouseByRef($ref);
        return $branch && ($branch['city_ref'] ?? '') === $cityRef ? ['ref' => $ref, 'name' => (string) $branch['description']] : null;
    }
}
