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

    /** @return array{items: list<array{ref: string, name: string, type: string}>, hasMore: bool} Branches and parcel lockers. */
    public function branches(string $cityRef, string $query, int $page): array
    {
        $result = (new NovaPoshtaPUDOProvider($this->cities, $this->warehouses))->searchPUDOByQuery(
            new SearchPUDORequestDTO($cityRef, $query, [PUDO::PUDO_TYPE_WAREHOUSE, PUDO::PUDO_TYPE_LOCKER], null, $page)
        );
        return [
            'items' => array_map(static fn (PUDO $pudo): array => ['ref' => (string) $pudo->id, 'name' => (string) $pudo->nameUa, 'type' => (string) $pudo->type], $result['data']),
            'hasMore' => $page * self::PAGE_SIZE < (int) $result['total'],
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
