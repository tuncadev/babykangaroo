<?php
declare(strict_types=1);
namespace BabyKangaroo\Insights\Admin;

use BabyKangaroo\Insights\IgLinks;
use BabyKangaroo\Insights\LiveVisitors;
use BabyKangaroo\Insights\OrderAttribution;
use BabyKangaroo\Insights\ProbeRepository;
use BabyKangaroo\Insights\Settings;
use BabyKangaroo\Insights\StatsRepository;
use BabyKangaroo\Insights\TrafficRepository;

defined('ABSPATH') || exit;

/** The repositories the screens read from. */
final class Services
{
    public function __construct(
        public readonly Settings $settings,
        public readonly StatsRepository $stats,
        public readonly LiveVisitors $live,
        public readonly TrafficRepository $traffic,
        public readonly ProbeRepository $probes,
        public readonly OrderAttribution $orders,
        public readonly IgLinks $igLinks,
    ) {
    }
}
