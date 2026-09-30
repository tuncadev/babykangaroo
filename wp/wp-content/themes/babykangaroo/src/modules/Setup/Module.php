<?php
declare(strict_types=1);

namespace BabyKangaroo\Modules\Setup;

use BabyKangaroo\Classes\Contracts\ModuleInterface;

final class Module implements ModuleInterface
{
    public function register(): void
    {
        add_action('after_setup_theme', [$this, 'setup']);
    }

    public function setup(): void
    {
        load_theme_textdomain('babykangaroo', get_template_directory() . '/languages');
        add_theme_support('title-tag');
        add_theme_support('post-thumbnails');
        add_theme_support('woocommerce');
    }
}
