<?php
declare(strict_types=1);

use BabyKangaroo\NovaPoshta\BranchEligibility as Rule;

define('ABSPATH', __DIR__);
require __DIR__ . '/../../wp/wp-content/mu-plugins/babykangaroo-nova-poshta/BranchEligibility.php';

function check(bool $condition, string $case): void
{
    if (!$condition) {
        throw new RuntimeException($case);
    }
    echo "PASS: $case\n";
}
function box(float $w, float $l, float $d, float $h): array
{
    return ['weight' => $w, 'length' => $l, 'width' => $d, 'height' => $h];
}

$freight = Rule::requirements([box(55, 175, 80, 12), box(1, 35, 35, 10), box(1, 10, 10, 10)], true);
check($freight['actual'] === 57.0 && $freight['piece'] === 55.0
    && Rule::accepts(Rule::FREIGHT, $freight, 1100, 0)
    && !Rule::accepts(Rule::REGULAR, $freight, 0, 0)
    && !Rule::accepts(Rule::LOCKER, $freight, 0, 0), '57 kg furniture fixture is accepted only by the freight baseline');

$light = Rule::requirements([box(20, 58, 30, 40)], true);
check(Rule::accepts(Rule::REGULAR, $light, 30, 30)
    && Rule::accepts(Rule::LOCKER, $light, 0, 0), 'compatible 20 kg package and rotated locker dimensions are accepted');

$edge = Rule::requirements([box(30, 10, 120, 70)], true);
check(Rule::accepts(Rule::REGULAR, $edge, 30, 30), 'exact 30 kg and dimensional boundaries are inclusive');
check(!Rule::accepts(Rule::REGULAR, Rule::requirements([box(20, 130, 30, 10)], true), 0, 0),
    'a 130 cm package is rejected even when directory caps are zero and its weight fits');

$bulky = Rule::requirements([box(20, 110, 65, 25)], true);
check($bulky['volumetric'] === 44.69 && !Rule::accepts(Rule::REGULAR, $bulky, 100, 100)
    && Rule::accepts(Rule::FREIGHT, $bulky, 100, 100), 'the 44.69 kg volumetric result overrides 20 kg actual for eligibility');

$multi = Rule::requirements([box(20, 30, 20, 10), box(20, 30, 20, 10)], true);
check(!Rule::accepts(Rule::REGULAR, $multi, 30, 0) && !Rule::accepts(Rule::FREIGHT, $multi, 30, 39)
    && Rule::accepts(Rule::FREIGHT, $multi, 30, 40), 'shipment and individual place caps are independent; totals are not split into labels');
check(!Rule::accepts(Rule::FREIGHT, $multi, 19, 100), 'generous shipment cap does not override a narrower place cap');

$mix = Rule::requirements([box(15, 30, 20, 10), box(1, 100, 40, 20)], true);
check($mix['piece'] === 20.0 && $mix['actual'] === 16.0 && $mix['volumetric'] === 21.5
    && Rule::accepts(Rule::REGULAR, $mix, 20, 22), 'the aggregate actual and volumetric totals are compared separately');

check(Rule::requirements([], true) === null
    && Rule::requirements([box(0, 20, 20, 20)], true) === null
    && Rule::requirements([box(20, 0, 20, 20)], true) === null
    && Rule::requirements([box(INF, 20, 20, 20)], true) === null
    && Rule::requirements([box(20, 20, 20, 20)], false) === null
    && !Rule::accepts(Rule::FREIGHT, null, 1100, 0), 'missing or invalid weight, dimensions and add-on data cannot approve any branch');

check(!Rule::accepts('unknown', $light, 100, 100)
    && !Rule::accepts(Rule::REGULAR, $light, -1, 100)
    && !Rule::accepts(Rule::REGULAR, $light, 100, INF), 'unknown service and invalid explicit directory limits are not accepted');
check(!Rule::accepts(Rule::FREIGHT, Rule::requirements([box(1001, 20, 20, 20)], true), 1100, 0),
    'an unverified directory cap cannot unlock a freight exception');
