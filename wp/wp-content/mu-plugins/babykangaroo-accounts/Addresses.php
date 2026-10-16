<?php
declare(strict_types=1);
namespace BabyKangaroo\Accounts;

defined('ABSPATH') || exit;

/**
 * Saved Nova Poshta delivery addresses in user meta, in the checkout's own shape (names, phone, city and
 * branch refs or street, building, apartment), so checkout can be prefilled from them. The first address
 * is the default; the default can be deleted only when it is the last one. The storefront validates the
 * fields; checkout checks the refs against the Nova Poshta directory again when an order is placed.
 */
final class Addresses
{
    private const META = '_bk_addresses';
    private const MAX = 10;
    private const FIELDS = ['label' => 40, 'firstName' => 60, 'lastName' => 60, 'phone' => 20, 'city' => 80, 'cityRef' => 40, 'branch' => 200, 'branchRef' => 40, 'street' => 120, 'building' => 20, 'apartment' => 20];

    /** @return list<array<string, mixed>> default first */
    public function all(\WP_User $user): array
    {
        $addresses = array_values(array_filter((array) get_user_meta($user->ID, self::META, true), 'is_array'));
        usort($addresses, static fn (array $a, array $b): int => (int) !empty($b['isDefault']) <=> (int) !empty($a['isDefault']));
        return $addresses;
    }

    /** @param array<string, mixed> $input */
    public function save(\WP_User $user, array $input): array|\WP_Error
    {
        $addresses = $this->all($user);
        $id = preg_match('/^a[a-f0-9]{12}$/', (string) ($input['id'] ?? '')) ? (string) $input['id'] : '';
        $index = $id === '' ? -1 : (int) array_search($id, array_column($addresses, 'id'), true);
        if ($id !== '' && ($index < 0 || ($addresses[$index]['id'] ?? '') !== $id)) {
            return new \WP_Error('not_found', 'Адресу не знайдено.', ['status' => 404]);
        }
        if ($id === '' && count($addresses) >= self::MAX) {
            return new \WP_Error('too_many', 'Можна зберегти до 10 адрес. Видаліть непотрібну.', ['status' => 409]);
        }
        $address = ['id' => $id !== '' ? $id : 'a' . bin2hex(random_bytes(6)), 'delivery' => ($input['delivery'] ?? '') === 'courier' ? 'courier' : 'branch'];
        foreach (self::FIELDS as $field => $max) {
            $address[$field] = mb_substr(trim(sanitize_text_field((string) ($input[$field] ?? ''))), 0, $max);
        }
        if ($address['delivery'] === 'courier') {
            $address['branch'] = $address['branchRef'] = '';
        } else {
            $address['street'] = $address['building'] = $address['apartment'] = '';
        }
        $address['isDefault'] = !empty($input['isDefault']) || !$addresses || ($index >= 0 && !empty($addresses[$index]['isDefault']));
        if ($index >= 0) {
            $addresses[$index] = $address;
        } else {
            $addresses[] = $address;
        }
        return $this->store($user, $addresses, $address['isDefault'] ? $address['id'] : null);
    }

    public function delete(\WP_User $user, string $id): array|\WP_Error
    {
        $addresses = $this->all($user);
        $target = array_values(array_filter($addresses, static fn (array $address): bool => $address['id'] === $id))[0] ?? null;
        if (!$target) {
            return new \WP_Error('not_found', 'Адресу не знайдено.', ['status' => 404]);
        }
        if (!empty($target['isDefault']) && count($addresses) > 1) {
            return new \WP_Error('default_address', 'Спочатку оберіть іншу основну адресу.', ['status' => 409]);
        }
        return $this->store($user, array_values(array_filter($addresses, static fn (array $address): bool => $address['id'] !== $id)), null);
    }

    public function makeDefault(\WP_User $user, string $id): array|\WP_Error
    {
        $addresses = $this->all($user);
        if (!in_array($id, array_column($addresses, 'id'), true)) {
            return new \WP_Error('not_found', 'Адресу не знайдено.', ['status' => 404]);
        }
        return $this->store($user, $addresses, $id);
    }

    /**
     * @param list<array<string, mixed>> $addresses
     * @return list<array<string, mixed>>
     */
    private function store(\WP_User $user, array $addresses, ?string $default): array
    {
        if ($default !== null) {
            foreach ($addresses as &$address) {
                $address['isDefault'] = $address['id'] === $default;
            }
            unset($address);
        }
        update_user_meta($user->ID, self::META, $addresses);
        return $this->all($user);
    }
}
