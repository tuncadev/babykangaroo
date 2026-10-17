<?php
declare(strict_types=1);
namespace BabyKangaroo\Business;

defined('ABSPATH') || exit;

/**
 * The seller's public business details in one option (bk_business_details). Defaults are the owner-confirmed
 * values of 2026-10-17, so a fresh site shows correct details before anyone opens the screen.
 * Everything here is published on the storefront; never add private data (bank accounts, costs).
 */
final class Details
{
    private const OPTION = 'bk_business_details';
    public const DAYS = ['Monday' => 'Пн', 'Tuesday' => 'Вт', 'Wednesday' => 'Ср', 'Thursday' => 'Чт', 'Friday' => 'Пт', 'Saturday' => 'Сб', 'Sunday' => 'Нд'];

    /** key => [label, type, group, help, required] */
    public const FIELDS = [
        'seller_name' => ['ПІБ продавця', 'text', 'Продавець', 'Як у реєстрі, наприклад «ФОП Прізвище Ім’я По батькові».', true],
        'tax_id' => ['РНОКПП (ІПН)', 'text', 'Продавець', '10 цифр.', true],
        'tax_status' => ['Оподаткування', 'text', 'Продавець', 'Наприклад «платник єдиного податку 3 групи, не є платником ПДВ».', true],
        'kved' => ['КВЕД', 'text', 'Продавець', 'Через кому.', false],
        'postal_code' => ['Індекс', 'text', 'Адреса реєстрації', '', true],
        'region' => ['Область', 'text', 'Адреса реєстрації', '', true],
        'city' => ['Місто', 'text', 'Адреса реєстрації', 'Без «м.», наприклад «Одеса».', true],
        'street' => ['Вулиця, будинок', 'text', 'Адреса реєстрації', 'Наприклад «вул. Героїв Крут, буд. 13».', true],
        'residence_same' => ['Фактичне місце проживання збігається з адресою реєстрації', 'checkbox', 'Адреса реєстрації', 'Закон «Про електронну комерцію» (ст. 7) вимагає публікувати обидві адреси.', false],
        'residence_address' => ['Фактичне місце проживання', 'text', 'Адреса реєстрації', 'Заповніть, лише якщо адреса відрізняється.', false],
        'email' => ['Електронна пошта', 'email', 'Контакти', '', true],
        'phone' => ['Телефон', 'tel', 'Контакти', 'У міжнародному форматі, наприклад +380936089592.', true],
        'work_days' => ['Робочі дні', 'days', 'Контакти', '', true],
        'opens' => ['Початок роботи', 'time', 'Контакти', '', true],
        'closes' => ['Кінець роботи', 'time', 'Контакти', '', true],
        'instagram' => ['Instagram', 'url', 'Контакти', 'Посилання на сторінку магазину; з’явиться в даних для пошукових систем.', false],
        'return_days' => ['Строк повернення, днів', 'number', 'Повернення і гарантія', 'Не менше 14 (Закон «Про захист прав споживачів»).', true],
        'return_branch' => ['Відділення «Нова пошта» для повернень', 'text', 'Повернення і гарантія', 'Номер відділення в Одесі. Порожньо — адресу надсилаємо після звернення покупця.', false],
        'warranty_months' => ['Гарантія, місяців', 'number', 'Повернення і гарантія', 'Не більше, ніж гарантія виробника.', true],
        'manufacturer_name' => ['Виробник', 'text', 'Виробник', 'Назва, як у документах виробника.', true],
        'manufacturer_address' => ['Адреса виробника', 'text', 'Виробник', 'Порожньо — на сайті буде «контакти виробника надаємо на запит».', false],
    ];

    private const DEFAULTS = [
        'seller_name' => 'ФОП Тунджа Озгюр Мурат',
        'tax_id' => '2948823552',
        'tax_status' => 'платник єдиного податку 3 групи, не є платником ПДВ',
        'kved' => '47.91, 47.59',
        'postal_code' => '65078',
        'region' => 'Одеська область',
        'city' => 'Одеса',
        'street' => 'вул. Героїв Крут, буд. 13',
        'residence_same' => true,
        'residence_address' => '',
        'email' => 'shop@babykangaroo.shop',
        'phone' => '+380936089592',
        'work_days' => ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
        'opens' => '09:00',
        'closes' => '18:00',
        'instagram' => '',
        'return_days' => 14,
        'return_branch' => '',
        'warranty_months' => 12,
        'manufacturer_name' => 'Viorina Deko',
        'manufacturer_address' => '',
    ];

    /** @return array<string, mixed> */
    public function get(): array
    {
        $stored = get_option(self::OPTION, []);
        return array_merge(self::DEFAULTS, is_array($stored) ? array_intersect_key($stored, self::DEFAULTS) : []);
    }

    public function modified(): string
    {
        return (string) get_option(self::OPTION . '_modified', '');
    }

    /**
     * Validates the posted form and saves it whole, or nothing.
     * @param array<string, mixed> $input
     * @return string[] labels of invalid fields (empty when saved)
     */
    public function save(array $input): array
    {
        $values = [];
        $errors = [];
        foreach (self::FIELDS as $key => [$label, $type, , , $required]) {
            $raw = $input[$key] ?? null;
            $value = match ($type) {
                'checkbox' => !empty($raw),
                'days' => array_values(array_intersect(array_keys(self::DAYS), array_map('strval', (array) $raw))),
                'number' => (int) $raw,
                'email' => sanitize_email((string) $raw),
                'url' => esc_url_raw(trim((string) $raw), ['https']),
                'tel' => preg_replace('/[^\d+]/', '', (string) $raw) ?? '',
                default => sanitize_text_field((string) $raw),
            };
            $valid = match ($key) {
                'tax_id' => (bool) preg_match('/^\d{10}$/', $value),
                'postal_code' => (bool) preg_match('/^\d{5}$/', $value),
                'email' => is_email($value) !== false,
                'phone' => (bool) preg_match('/^\+\d{10,15}$/', $value),
                'opens', 'closes' => (bool) preg_match('/^([01]\d|2[0-3]):[0-5]\d$/', $value),
                'return_days' => $value >= 14 && $value <= 365,
                'warranty_months' => $value >= 1 && $value <= 120,
                'instagram' => $value === '' || str_starts_with($value, 'https://'),
                default => !$required || $value !== '' && $value !== [],
            };
            if (!$valid) {
                $errors[] = $label;
            }
            $values[$key] = $value;
        }
        if (!$values['residence_same'] && $values['residence_address'] === '') {
            $errors[] = self::FIELDS['residence_address'][0];
        }
        if ($errors) {
            return $errors;
        }
        update_option(self::OPTION, $values, false);
        update_option(self::OPTION . '_modified', gmdate('c'), false);
        return [];
    }

    /** The public shape the storefront reads. */
    public function toPublic(): array
    {
        $d = $this->get();
        $address = sprintf('%s, %s, м. %s, %s', $d['postal_code'], $d['region'], $d['city'], $d['street']);
        return [
            'seller' => ['name' => $d['seller_name'], 'taxId' => $d['tax_id'], 'taxStatus' => $d['tax_status'], 'kved' => $d['kved']],
            'address' => ['postalCode' => $d['postal_code'], 'region' => $d['region'], 'city' => $d['city'], 'street' => $d['street'], 'full' => $address],
            'residence' => $d['residence_same'] ? $address : $d['residence_address'],
            'residenceSame' => (bool) $d['residence_same'],
            'email' => $d['email'],
            'phone' => $d['phone'],
            'hours' => ['days' => array_values($d['work_days']), 'opens' => $d['opens'], 'closes' => $d['closes']],
            'instagram' => $d['instagram'],
            'returnDays' => (int) $d['return_days'],
            'returnBranch' => $d['return_branch'],
            'warrantyMonths' => (int) $d['warranty_months'],
            'manufacturer' => ['name' => $d['manufacturer_name'], 'address' => $d['manufacturer_address']],
            'modified' => $this->modified(),
        ];
    }
}
