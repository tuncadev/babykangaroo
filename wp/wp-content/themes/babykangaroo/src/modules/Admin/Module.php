<?php
declare(strict_types=1);

namespace BabyKangaroo\Modules\Admin;

use BabyKangaroo\Classes\Contracts\ModuleInterface;
use BabyKangaroo\Classes\Settings;

final class Module implements ModuleInterface
{
    public const PAGE = 'babykangaroo';

    public function __construct(private readonly Settings $settings)
    {
    }

    public function register(): void
    {
        add_action('admin_menu', [$this, 'addPage']);
        add_action('admin_init', [$this, 'registerSettings']);
    }

    public function addPage(): void
    {
        add_theme_page('BabyKangaroo', 'BabyKangaroo', 'manage_options', self::PAGE, [$this, 'render']);
    }

    public function registerSettings(): void
    {
        register_setting(Settings::GROUP, Settings::OPTION, [
            'type' => 'array',
            'sanitize_callback' => [$this->settings, 'sanitize'],
            'default' => ['frontend_url' => ''],
            'show_in_rest' => false,
        ]);
    }

    public function render(): void
    {
        if (!current_user_can('manage_options')) {
            return;
        }

        $frontendUrl = $this->settings->frontendUrl();
        $graphqlAvailable = function_exists('register_graphql_field');
        require get_template_directory() . '/templates/admin/settings.php';
    }
}
