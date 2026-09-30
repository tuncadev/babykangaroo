<?php
declare(strict_types=1);

namespace BabyKangaroo\Modules\Assets;

use BabyKangaroo\Classes\Assets\Vite;
use BabyKangaroo\Classes\Contracts\ModuleInterface;
use BabyKangaroo\Modules\Admin\Module as Admin;

final class Module implements ModuleInterface
{
    public function __construct(private readonly Vite $vite)
    {
    }

    public function register(): void
    {
        add_action('admin_enqueue_scripts', [$this, 'enqueue']);
        add_filter('script_loader_tag', [$this->vite, 'moduleTag'], 10, 3);
    }

    public function enqueue(string $hook): void
    {
        if (in_array($hook, ['appearance_page_' . Admin::PAGE, 'appearance_page_babykangaroo-homepage'], true)) {
            $this->vite->enqueue('assets/js/admin.js', 'babykangaroo-admin');
        }
    }
}
