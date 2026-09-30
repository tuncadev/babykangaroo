<?php
declare(strict_types=1);

namespace BabyKangaroo\Modules\GraphQL;

use BabyKangaroo\Classes\Contracts\ModuleInterface;
use BabyKangaroo\Classes\Settings;

final class Module implements ModuleInterface
{
    public function __construct(private readonly Settings $settings)
    {
    }

    public function register(): void
    {
        add_action('graphql_register_types', [$this, 'registerTypes']);
    }

    public function registerTypes(): void
    {
        if (!function_exists('register_graphql_object_type') || !function_exists('register_graphql_field')) {
            return;
        }

        register_graphql_object_type('BabyKangarooSettings', [
            'description' => 'Public storefront settings; contains no private configuration.',
            'fields' => [
                'siteName' => ['type' => 'String'],
                'siteDescription' => ['type' => 'String'],
                'frontendUrl' => ['type' => 'String'],
            ],
        ]);

        register_graphql_field('RootQuery', 'babyKangarooSettings', [
            'type' => 'BabyKangarooSettings',
            'description' => 'Public BabyKangaroo configuration for the Next.js storefront.',
            'resolve' => [$this, 'resolveSettings'],
        ]);
    }

    /** @return array{siteName: string, siteDescription: string, frontendUrl: ?string} */
    public function resolveSettings(): array
    {
        return [
            'siteName' => (string) get_bloginfo('name'),
            'siteDescription' => (string) get_bloginfo('description'),
            'frontendUrl' => $this->settings->frontendUrl() ?: null,
        ];
    }
}
