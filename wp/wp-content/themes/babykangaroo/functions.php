<?php
/** Theme entry point. All behavior lives in registered OOP modules. */
declare(strict_types=1);

if (!defined('ABSPATH')) {
    exit;
}

require_once __DIR__ . '/src/classes/Autoloader.php';
\BabyKangaroo\Classes\Autoloader::register(__DIR__ . '/src');
require_once __DIR__ . '/src/theme_functions/init.php';
