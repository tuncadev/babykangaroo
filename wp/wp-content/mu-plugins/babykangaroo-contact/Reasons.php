<?php
declare(strict_types=1);
namespace BabyKangaroo\Contact;

defined('ABSPATH') || exit;

/**
 * Server-side rules for every contact reason. Keep in sync with next/lib/contact-reasons.ts (labels, fields,
 * requirements, patterns, attachment limits); the storefront validates the same rules for the shopper first.
 */
final class Reasons
{
    public const CHANNELS = ['Дзвінок', 'SMS або месенджер', 'E-mail'];
    public const MESSAGE_MIN = 10;
    public const MESSAGE_MAX = 2000;

    private const IMAGES = ['jpg' => ['image/jpeg'], 'jpeg' => ['image/jpeg'], 'png' => ['image/png'], 'webp' => ['image/webp'], 'heic' => ['image/heic', 'image/heif', 'application/octet-stream']];
    private const PDF = ['pdf' => ['application/pdf']];
    private const OFFICE = [
        'doc' => ['application/msword', 'application/vnd.ms-office', 'application/octet-stream', 'application/CDFV2'],
        'docx' => ['application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/zip', 'application/octet-stream'],
        'xls' => ['application/vnd.ms-excel', 'application/vnd.ms-office', 'application/octet-stream', 'application/CDFV2'],
        'xlsx' => ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'application/zip', 'application/octet-stream'],
    ];

    /** @return array<string, array<string, mixed>> */
    public function all(): array
    {
        $order = ['name' => 'order_number', 'label' => 'Номер замовлення', 'type' => 'text', 'required' => true, 'pattern' => '/^\d{3,10}$/', 'error' => 'Номер замовлення — від 3 до 10 цифр.'];
        return [
            'product' => [
                'label' => 'Питання про товар',
                'fields' => [
                    ['name' => 'product', 'label' => 'Модель або посилання на товар', 'type' => 'text', 'required' => true],
                    ['name' => 'topics', 'label' => 'Що цікавить', 'type' => 'chips', 'options' => ['Розміри', 'Кольори та матеріали', 'Комплектація', 'Терміни виготовлення', 'Ціна']],
                    ['name' => 'room_size', 'label' => 'Розміри кімнати', 'type' => 'text'],
                ],
                'messageOptional' => false,
                'attachments' => ['max' => 3, 'min' => 0, 'mb' => 10, 'types' => self::IMAGES],
            ],
            'order' => [
                'label' => 'Статус замовлення',
                'fields' => [
                    $order,
                    ['name' => 'order_topic', 'label' => 'Що потрібно', 'type' => 'radio', 'required' => true, 'options' => ['Дізнатися статус', 'Змінити замовлення', 'Скасувати замовлення', 'Питання щодо оплати']],
                ],
                'messageOptional' => true,
                'attachments' => ['max' => 0, 'min' => 0, 'mb' => 0, 'types' => []],
            ],
            'delivery' => [
                'label' => 'Доставка Новою поштою',
                'fields' => [
                    ['name' => 'ttn', 'label' => 'Номер ТТН', 'type' => 'text', 'pattern' => '/^\d{14}$/', 'error' => 'Номер ТТН має 14 цифр.'],
                    ['name' => 'city', 'label' => 'Місто доставки', 'type' => 'text', 'required' => true],
                    ['name' => 'delivery_topic', 'label' => 'Що сталося', 'type' => 'select', 'required' => true, 'options' => ['Де моя посилка?', 'Змінити відділення або адресу', 'Пошкоджена упаковка', 'Кур’єрська доставка', 'Інше']],
                ],
                'messageOptional' => false,
                'attachments' => ['max' => 3, 'min' => 0, 'mb' => 10, 'types' => self::IMAGES],
            ],
            'return' => [
                'label' => 'Повернення або гарантія',
                'fields' => [
                    ['name' => 'claim_type', 'label' => 'Тип звернення', 'type' => 'radio', 'required' => true, 'options' => ['Повернення', 'Обмін', 'Гарантійний випадок']],
                    $order,
                    ['name' => 'product', 'label' => 'Товар', 'type' => 'text', 'required' => true],
                    ['name' => 'received_at', 'label' => 'Дата отримання', 'type' => 'date', 'required' => true],
                ],
                'messageOptional' => false,
                'attachments' => ['max' => 5, 'min' => 1, 'mb' => 10, 'types' => self::IMAGES],
            ],
            'wholesale' => [
                'label' => 'Співпраця та опт',
                'requireEmail' => true,
                'fields' => [
                    ['name' => 'company', 'label' => 'Компанія або студія', 'type' => 'text', 'required' => true],
                    ['name' => 'edrpou', 'label' => 'Код ЄДРПОУ', 'type' => 'text', 'pattern' => '/^\d{8}$/', 'error' => 'Код ЄДРПОУ має 8 цифр.'],
                    ['name' => 'partner_type', 'label' => 'Хто ви', 'type' => 'select', 'required' => true, 'options' => ['Дизайнер інтерʼєру', 'Меблевий магазин', 'Дитячий садок або заклад', 'Готель або забудовник', 'Інше']],
                    ['name' => 'volume', 'label' => 'Орієнтовний обсяг', 'type' => 'text'],
                ],
                'messageOptional' => false,
                'attachments' => ['max' => 3, 'min' => 0, 'mb' => 20, 'types' => self::IMAGES + self::PDF + self::OFFICE],
            ],
            'other' => [
                'label' => 'Інше питання',
                'fields' => [['name' => 'subject', 'label' => 'Тема', 'type' => 'text']],
                'messageOptional' => false,
                'attachments' => ['max' => 2, 'min' => 0, 'mb' => 10, 'types' => self::IMAGES + self::PDF],
            ],
        ];
    }

    /** @return array<string, mixed>|null */
    public function get(string $id): ?array
    {
        return $this->all()[$id] ?? null;
    }

    /** True when the file name's extension and the detected MIME type are allowed for the reason. */
    public function acceptsFile(array $reason, string $name, string $mime = ''): bool
    {
        $extension = strtolower(pathinfo($name, PATHINFO_EXTENSION));
        $types = $reason['attachments']['types'][$extension] ?? null;
        return $types !== null && ($mime === '' || in_array($mime, $types, true));
    }

    /**
     * Validates the submitted fields. Returns [clean values in display order, errors by field name].
     * @param array<string, mixed> $input
     * @return array{0: array<string, array{label: string, value: string}>, 1: array<string, string>}
     */
    public function validate(array $reason, array $input): array
    {
        $values = [];
        $errors = [];
        $fields = is_array($input['fields'] ?? null) ? $input['fields'] : [];
        foreach ($reason['fields'] as $field) {
            $name = $field['name'];
            $raw = $fields[$name] ?? '';
            if ($field['type'] === 'chips') {
                $chosen = array_values(array_intersect($field['options'], is_array($raw) ? array_map('strval', $raw) : []));
                $value = implode(', ', $chosen);
            } else {
                $value = is_scalar($raw) ? $this->text((string) $raw, 300) : '';
            }
            if ($value === '') {
                if (!empty($field['required'])) {
                    $errors[$name] = 'Заповніть поле «' . $field['label'] . '».';
                }
                continue;
            }
            $compact = preg_replace('/\s+/u', '', $value) ?? $value;
            if (isset($field['pattern']) && !preg_match($field['pattern'], $compact)) {
                $errors[$name] = $field['error'] ?? 'Перевірте поле «' . $field['label'] . '».';
            } elseif (in_array($field['type'], ['radio', 'select'], true) && !in_array($value, $field['options'], true)) {
                $errors[$name] = 'Оберіть варіант у полі «' . $field['label'] . '».';
            } elseif ($field['type'] === 'date' && (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $value) || $value > wp_date('Y-m-d'))) {
                $errors[$name] = 'Дата не може бути в майбутньому.';
            }
            $values[$name] = ['label' => $field['label'], 'value' => isset($field['pattern']) ? $compact : $value];
        }

        $message = $this->text((string) ($input['message'] ?? ''), self::MESSAGE_MAX, true);
        if ($message === '' && empty($reason['messageOptional'])) {
            $errors['message'] = 'Напишіть кілька слів про ваше питання.';
        } elseif ($message !== '' && mb_strlen($message) < self::MESSAGE_MIN) {
            $errors['message'] = 'Опишіть трохи детальніше — щонайменше 10 символів.';
        }
        if ($message !== '') {
            $values['message'] = ['label' => 'Повідомлення', 'value' => $message];
        }

        $name = $this->text((string) ($input['name'] ?? ''), 80);
        if ($name === '') {
            $errors['name'] = 'Вкажіть, як до вас звертатися.';
        }
        $phone = $this->phone((string) ($input['phone'] ?? ''));
        if ($phone === '') {
            $errors['phone'] = 'Вкажіть номер у форматі +380 XX XXX XX XX.';
        }
        $email = trim((string) ($input['email'] ?? ''));
        if ($email !== '' && !is_email($email)) {
            $errors['email'] = 'Вкажіть e-mail у форматі name@example.com.';
        } elseif ($email === '' && !empty($reason['requireEmail'])) {
            $errors['email'] = 'Для співпраці потрібен e-mail.';
        }
        $channel = (string) ($input['channel'] ?? self::CHANNELS[0]);
        if (!in_array($channel, self::CHANNELS, true)) {
            $channel = self::CHANNELS[0];
        }
        $values['name'] = ['label' => 'Імʼя', 'value' => $name];
        $values['phone'] = ['label' => 'Телефон', 'value' => $phone];
        if ($email !== '') {
            $values['email'] = ['label' => 'E-mail', 'value' => sanitize_email($email)];
        }
        $values['channel'] = ['label' => 'Як відповісти', 'value' => $channel];
        return [$values, $errors];
    }

    /** +380XXXXXXXXX, or "" when the number is not Ukrainian. */
    public function phone(string $value): string
    {
        $digits = preg_replace('/\D/', '', $value) ?? '';
        if (strlen($digits) === 10 && $digits[0] === '0') {
            $digits = '38' . $digits;
        }
        return preg_match('/^380\d{9}$/', $digits) ? '+' . $digits : '';
    }

    private function text(string $value, int $max, bool $multiline = false): string
    {
        $value = $multiline ? sanitize_textarea_field($value) : sanitize_text_field($value);
        return trim(mb_substr($value, 0, $max));
    }
}
