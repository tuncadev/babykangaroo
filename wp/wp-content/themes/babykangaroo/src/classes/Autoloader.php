<?php
declare(strict_types=1);

namespace BabyKangaroo\Classes;

final class Autoloader
{
    private static string $sourcePath;

    public static function register(string $sourcePath): void
    {
        self::$sourcePath = rtrim($sourcePath, '/');
        spl_autoload_register([self::class, 'load']);
    }

    public static function load(string $class): void
    {
        $paths = [
            'BabyKangaroo\\Classes\\' => '/classes/',
            'BabyKangaroo\\Modules\\' => '/modules/',
        ];

        foreach ($paths as $prefix => $directory) {
            if (!str_starts_with($class, $prefix)) {
                continue;
            }

            $relative = str_replace('\\', '/', substr($class, strlen($prefix)));
            $file = self::$sourcePath . $directory . $relative . '.php';

            if (is_file($file)) {
                require_once $file;
            }
            return;
        }
    }
}
