<?php
declare(strict_types=1);
namespace BabyKangaroo\Contact;

defined('ABSPATH') || exit;

/**
 * Plain-text mail through wp_mail, which the babykangaroo-mail mu-plugin sends via the shop's SMTP mailbox.
 * The shop gets the request at the «Дані магазину» e-mail with Reply-To set to the customer; files are attached
 * while they total at most 10 MB, otherwise the mail links to the request in wp-admin. The customer gets a short
 * confirmation when they gave an e-mail.
 */
final class Mailer
{
    private const ATTACH_LIMIT = 10 * 1024 * 1024;

    public function __construct(private readonly Storage $storage)
    {
    }

    /** @param array{number: string, reasonLabel: string, values: array<string, array{label: string, value: string}>, files: list<array{name: string, file: string, size: int, mime: string}>} $request */
    public function notifyShop(int $id, array $request): bool
    {
        $shop = $this->business();
        $values = $request['values'];
        $lines = ['Нове звернення ' . $request['number'], 'Тема: ' . $request['reasonLabel'], ''];
        foreach ($values as $row) {
            $lines[] = $row['label'] . ': ' . $row['value'];
        }
        $attachments = [];
        $total = 0;
        if ($request['files']) {
            $lines[] = '';
            $lines[] = 'Файли:';
            foreach ($request['files'] as $file) {
                $lines[] = '— ' . $file['name'] . ' (' . size_format($file['size']) . ')';
                $total += $file['size'];
            }
            if ($total <= self::ATTACH_LIMIT) {
                $attachments = array_values(array_filter(array_map(fn (array $file): string => $this->storage->path($file['file']), $request['files'])));
            } else {
                $lines[] = 'Файли завеликі для листа — завантажте їх у зверненні в адмінці.';
            }
        }
        $lines[] = '';
        $lines[] = 'Відкрити в адмінці: ' . admin_url('post.php?post=' . $id . '&action=edit');
        $headers = [];
        if (isset($values['email'])) {
            $headers[] = sprintf('Reply-To: %s <%s>', $this->header($values['name']['value'] ?? ''), $values['email']['value']);
        }
        $subject = sprintf('Звернення %s: %s — %s', $request['number'], $request['reasonLabel'], $values['name']['value'] ?? '');
        return wp_mail($shop['email'], $this->header($subject), implode("\n", $lines), $headers, $attachments);
    }

    /** @param array{number: string, reasonLabel: string, values: array<string, array{label: string, value: string}>} $request */
    public function confirmCustomer(array $request): bool
    {
        $email = $request['values']['email']['value'] ?? '';
        if ($email === '') {
            return true;
        }
        $shop = $this->business();
        $name = $request['values']['name']['value'] ?? '';
        $lines = [
            $name !== '' ? "Вітаємо, {$name}!" : 'Вітаємо!',
            '',
            sprintf('Ми отримали ваше звернення %s («%s»).', $request['number'], $request['reasonLabel']),
            'Відповімо в робочі години: ' . $shop['hours'] . '.',
            '',
            'Якщо щось термінове, телефонуйте: ' . $shop['phone'] . '.',
            'Щоб доповнити звернення, просто відповідайте на цей лист і вкажіть номер ' . $request['number'] . '.',
            '',
            'BabyKangaroo — магазин дитячих меблів',
        ];
        $headers = $shop['email'] !== '' ? ['Reply-To: BabyKangaroo <' . $shop['email'] . '>'] : [];
        return wp_mail($email, 'Ваше звернення ' . $request['number'] . ' прийнято — BabyKangaroo', implode("\n", $lines), $headers);
    }

    /** @return array{email: string, phone: string, hours: string} */
    private function business(): array
    {
        $known = class_exists(\BabyKangaroo\Business\Details::class);
        $details = $known ? (new \BabyKangaroo\Business\Details())->get() : [];
        $email = is_email((string) ($details['email'] ?? '')) ? (string) $details['email'] : (string) get_option('admin_email');
        $names = $known ? \BabyKangaroo\Business\Details::DAYS : [];
        $week = array_keys($names);
        $days = array_values(array_filter($week, static fn (string $day): bool => in_array($day, (array) ($details['work_days'] ?? []), true)));
        // A run of three or more consecutive days is written as a range: «Пн–Пт».
        $first = $days ? (int) array_search($days[0], $week, true) : 0;
        $range = count($days) > 2 && array_slice($week, $first, count($days)) === $days;
        $label = $range ? $names[$days[0]] . '–' . $names[$days[count($days) - 1]] : implode(', ', array_map(static fn (string $day): string => $names[$day], $days));
        $time = ($details['opens'] ?? '') !== '' ? $details['opens'] . '–' . $details['closes'] : '';
        $hours = implode(', ', array_filter([$label, $time]));
        return ['email' => $email, 'phone' => $this->displayPhone((string) ($details['phone'] ?? '')), 'hours' => $hours];
    }

    private function displayPhone(string $phone): string
    {
        return preg_match('/^\+380(\d{2})(\d{3})(\d{2})(\d{2})$/', $phone, $m) ? "+380 {$m[1]} {$m[2]} {$m[3]} {$m[4]}" : $phone;
    }

    /** Header-safe text: no line breaks, no angle brackets. */
    private function header(string $value): string
    {
        return trim(str_replace(["\r", "\n", '<', '>'], ' ', $value));
    }
}
