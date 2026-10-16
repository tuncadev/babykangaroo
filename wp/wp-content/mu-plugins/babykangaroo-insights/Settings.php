<?php
declare(strict_types=1);
namespace BabyKangaroo\Insights;

defined('ABSPATH') || exit;

/** Tracking switch, excluded IPs (single addresses or CIDR ranges, IPv4/IPv6), popularity window and retention. */
final class Settings
{
    private const OPTION = 'bk_insights_settings';
    public const WINDOWS = [7, 30, 90];

    /** @return array{enabled: bool, excluded_ips: string[], window_days: int, traffic_months: int, probe_days: int} */
    public function get(): array
    {
        $saved = get_option(self::OPTION, []);
        $saved = is_array($saved) ? $saved : [];
        $window = (int) ($saved['window_days'] ?? 30);
        return [
            'enabled' => (bool) ($saved['enabled'] ?? true),
            'excluded_ips' => array_values(array_filter((array) ($saved['excluded_ips'] ?? []), 'is_string')),
            'window_days' => in_array($window, self::WINDOWS, true) ? $window : 30,
            'traffic_months' => max(1, min(36, (int) ($saved['traffic_months'] ?? 13))),
            'probe_days' => max(7, min(365, (int) ($saved['probe_days'] ?? 30))),
        ];
    }

    /** @return string[] lines that are not valid addresses or ranges */
    public function save(bool $enabled, string $ips, int $windowDays, int $trafficMonths = 13, int $probeDays = 30): array
    {
        $valid = [];
        $invalid = [];
        foreach (preg_split('/[\s,]+/', $ips) ?: [] as $line) {
            $line = trim($line);
            if ($line === '') {
                continue;
            }
            self::validRange($line) ? $valid[] = $line : $invalid[] = $line;
        }
        update_option(self::OPTION, [
            'enabled' => $enabled,
            'excluded_ips' => array_values(array_unique($valid)),
            'window_days' => in_array($windowDays, self::WINDOWS, true) ? $windowDays : 30,
            'traffic_months' => max(1, min(36, $trafficMonths)),
            'probe_days' => max(7, min(365, $probeDays)),
        ], false);
        return $invalid;
    }

    public function excluded(string $ip): bool
    {
        if (!filter_var($ip, FILTER_VALIDATE_IP)) {
            return false;
        }
        foreach ($this->get()['excluded_ips'] as $range) {
            if (self::inRange($ip, $range)) {
                return true;
            }
        }
        return false;
    }

    public function counting(string $ip): bool
    {
        return $this->get()['enabled'] && !$this->excluded($ip);
    }

    private static function validRange(string $range): bool
    {
        [$address, $bits] = array_pad(explode('/', $range, 2), 2, null);
        if (!filter_var($address, FILTER_VALIDATE_IP)) {
            return false;
        }
        $max = str_contains($address, ':') ? 128 : 32;
        return $bits === null || (ctype_digit($bits) && (int) $bits <= $max);
    }

    private static function inRange(string $ip, string $range): bool
    {
        [$address, $bits] = array_pad(explode('/', $range, 2), 2, null);
        $ipBinary = @inet_pton($ip);
        $rangeBinary = @inet_pton((string) $address);
        if ($ipBinary === false || $rangeBinary === false || strlen($ipBinary) !== strlen($rangeBinary)) {
            return false;
        }
        $bits = $bits === null ? strlen($ipBinary) * 8 : (int) $bits;
        $bytes = intdiv($bits, 8);
        if (substr($ipBinary, 0, $bytes) !== substr($rangeBinary, 0, $bytes)) {
            return false;
        }
        $rest = $bits % 8;
        if ($rest === 0) {
            return true;
        }
        $mask = (0xFF << (8 - $rest)) & 0xFF;
        return (ord($ipBinary[$bytes]) & $mask) === (ord($rangeBinary[$bytes]) & $mask);
    }
}
