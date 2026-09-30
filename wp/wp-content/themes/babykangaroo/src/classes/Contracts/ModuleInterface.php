<?php
declare(strict_types=1);

namespace BabyKangaroo\Classes\Contracts;

interface ModuleInterface
{
    public function register(): void;
}
