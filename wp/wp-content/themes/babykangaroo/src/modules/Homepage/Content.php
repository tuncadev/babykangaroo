<?php
declare(strict_types=1);
namespace BabyKangaroo\Modules\Homepage;

final class Content
{
    public const OPTION = 'babykangaroo_homepage';

    public function fields(): array
    {
        return json_decode((string) file_get_contents(get_template_directory() . '/config/homepage-fields.json'), true) ?: [];
    }

    public function copy(): array
    {
        $saved = get_option(self::OPTION, []);
        $values = [];
        foreach ($this->fields() as $key => $field) {
            $values[$key] = (string) ($saved['copy'][$key] ?? $field['default']);
        }
        return $values;
    }

    public function selections(): array
    {
        return get_option(self::OPTION, [])['products'] ?? [];
    }

    public function sanitize(mixed $input): array
    {
        $result = ['copy' => [], 'products' => []];
        foreach ($this->fields() as $key => $field) {
            $value = $input['copy'][$key] ?? $field['default'];
            $value = is_string($value) ? $value : $field['default'];
            if ($field['type'] === 'image') {
                $value = str_starts_with($value, '/images/') ? $value : esc_url_raw($value, ['http', 'https']);
            } else {
                $value = sanitize_textarea_field($value);
            }
            $result['copy'][$key] = $value;
        }
        foreach (['collection', 'fan', 'editorial'] as $section) {
            $ids = array_values(array_unique(array_map('absint', (array) ($input['products'][$section] ?? []))));
            $result['products'][$section] = array_values(array_filter($ids, static fn(int $id): bool => get_post_type($id) === 'product'));
        }
        return $result;
    }
}
