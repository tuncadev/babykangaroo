<?php
declare(strict_types=1);
namespace BabyKangaroo\Receipts;

defined('ABSPATH') || exit;

/**
 * Vchasno.Kasa cloud PRRO API: https://wiki-kasa.vchasno.ua/uk/cloud/CloudAPI
 * One endpoint for every task; the cash register token goes in Authorization as is (no "Bearer").
 * res 0 means done; otherwise res_action says whether to repeat (1, 2) or stop for a manual fix (3).
 * The tag identifies a task, so repeating a request with the same tag never makes a second receipt.
 */
final class VchasnoKasa
{
    private const URL = 'https://kasa.vchasno.ua/api/v3/fiscal/execute';

    public function __construct(private readonly string $token)
    {
    }

    public function ready(): bool
    {
        return trim($this->token) !== '';
    }

    /**
     * @param array<string, mixed> $task Request body (tag, source, fiscal, userinfo).
     * @return array<string, mixed> The response (res, res_action, errortxt, info).
     * @throws \RuntimeException When the service cannot be reached or answers with no JSON.
     */
    public function execute(array $task): array
    {
        $result = wp_remote_post(self::URL, [
            'timeout' => 30,
            'headers' => ['Authorization' => trim($this->token), 'Content-Type' => 'application/json'],
            'body' => wp_json_encode($task + ['source' => 'babykangaroo']),
        ]);
        $data = is_wp_error($result) ? null : json_decode(wp_remote_retrieve_body($result), true);
        if (!is_array($data)) {
            throw new \RuntimeException(is_wp_error($result) ? $result->get_error_message() : 'HTTP ' . wp_remote_retrieve_response_code($result));
        }
        return $data;
    }
}
