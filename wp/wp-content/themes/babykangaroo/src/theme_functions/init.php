<?php
/** Composition root: add new modules here, not in functions.php. */
declare(strict_types=1);

use BabyKangaroo\Classes\Application;
use BabyKangaroo\Classes\Assets\Vite;
use BabyKangaroo\Classes\Settings;
use BabyKangaroo\Modules;

if (!defined('ABSPATH')) {
    exit;
}

$settings = new Settings();
$vite = new Vite(get_template_directory(), get_template_directory_uri());

(new Application([
    new Modules\Setup\Module(),
    new Modules\Admin\Module($settings),
    new Modules\Assets\Module($vite),
    new Modules\GraphQL\Module($settings),
    new Modules\Homepage\Module(),
    new Modules\Menu\Module(),
    new Modules\Commerce\Module(),
    new Modules\Revalidation\Module($settings),
]))->boot();

unset($settings, $vite);
