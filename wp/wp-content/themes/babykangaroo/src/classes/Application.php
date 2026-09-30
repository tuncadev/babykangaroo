<?php
declare(strict_types=1);

namespace BabyKangaroo\Classes;

use BabyKangaroo\Classes\Contracts\ModuleInterface;

final class Application
{
    private bool $booted = false;

    /** @param list<ModuleInterface> $modules */
    public function __construct(private readonly array $modules)
    {
    }

    public function boot(): void
    {
        if ($this->booted) {
            return;
        }

        foreach ($this->modules as $module) {
            $module->register();
        }
        $this->booted = true;
    }
}
