<?php
declare(strict_types=1);

namespace BabyKangaroo\Classes;

final class Settings
{
    public const OPTION = 'babykangaroo_settings';
    public const GROUP = 'babykangaroo_settings_group';

    public function frontendUrl(): string
    {
        $options = get_option(self::OPTION, []);
        $url = is_array($options) ? ($options['frontend_url'] ?? '') : '';
        return is_string($url) ? esc_url_raw($url, ['http', 'https']) : '';
    }

    /** @return array{frontend_url: string} */
    public function sanitize(mixed $input): array
    {
        $url = is_array($input) && is_string($input['frontend_url'] ?? null)
            ? trim($input['frontend_url']) : '';

        if ($url === '') {
            return ['frontend_url' => ''];
        }

        $parts = wp_parse_url($url);
        if (!is_array($parts) || empty($parts['host'])
            || !in_array(strtolower($parts['scheme'] ?? ''), ['https', 'http'], true)
            || isset($parts['user']) || isset($parts['pass'])
            || isset($parts['query']) || isset($parts['fragment'])) {
            add_settings_error(self::OPTION, 'invalid_frontend_url', __('Вкажіть повну HTTP(S)-адресу вітрини без пароля, параметрів або фрагмента.', 'babykangaroo'));
            return ['frontend_url' => $this->frontendUrl()];
        }

        return ['frontend_url' => untrailingslashit(esc_url_raw($url, ['http', 'https']))];
    }
}
