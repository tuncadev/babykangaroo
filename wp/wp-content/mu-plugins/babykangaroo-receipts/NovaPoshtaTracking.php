<?php
declare(strict_types=1);
namespace BabyKangaroo\Receipts;

defined('ABSPATH') || exit;

/**
 * Nova Poshta waybill statuses (API 2.0, TrackingDocument.getStatusDocuments), up to 100 waybills per call.
 * The recipient's phone with each waybill unlocks the full status, including the «Контроль оплати» amount.
 */
final class NovaPoshtaTracking
{
    private const URL = 'https://api.novaposhta.ua/v2.0/json/';
    private const BATCH = 100;
    /** Received by the buyer (9), with the money transfer pending or paid out (10, 11), or redelivery created (106). */
    private const RECEIVED = [9, 10, 11, 106];

    public function __construct(private readonly string $apiKey)
    {
    }

    public function ready(): bool
    {
        return trim($this->apiKey) !== '';
    }

    /**
     * @param array<string, string> $waybills Waybill number => recipient phone.
     * @return array<string, array{received: bool, status: string, paid: ?float}> Only waybills Nova Poshta answered for.
     * @throws \RuntimeException When Nova Poshta cannot be reached or refuses the request.
     */
    public function statuses(array $waybills): array
    {
        $result = [];
        foreach (array_chunk($waybills, self::BATCH, true) as $chunk) {
            $documents = [];
            foreach ($chunk as $number => $phone) {
                $documents[] = ['DocumentNumber' => (string) $number, 'Phone' => preg_replace('/\D+/', '', $phone)];
            }
            foreach ($this->call($documents) as $row) {
                $number = (string) ($row['Number'] ?? '');
                if ($number === '') {
                    continue;
                }
                $paid = $row['AfterpaymentOnGoodsCost'] ?? null;
                $result[$number] = [
                    'received' => in_array((int) ($row['StatusCode'] ?? 0), self::RECEIVED, true),
                    'status' => (string) ($row['Status'] ?? ''),
                    'paid' => is_numeric($paid) && (float) $paid > 0 ? (float) $paid : null,
                ];
            }
        }
        return $result;
    }

    /**
     * @param list<array<string, string>> $documents
     * @return list<array<string, mixed>>
     */
    private function call(array $documents): array
    {
        $response = wp_remote_post(self::URL, [
            'timeout' => 20,
            'headers' => ['Content-Type' => 'application/json'],
            'body' => wp_json_encode([
                'apiKey' => trim($this->apiKey),
                'modelName' => 'TrackingDocument',
                'calledMethod' => 'getStatusDocuments',
                'methodProperties' => ['Documents' => $documents],
            ]),
        ]);
        $data = is_wp_error($response) ? null : json_decode(wp_remote_retrieve_body($response), true);
        if (!is_array($data) || empty($data['success'])) {
            $errors = is_array($data) ? implode('; ', array_map('strval', (array) ($data['errors'] ?? []))) : '';
            throw new \RuntimeException('Нова пошта: ' . ($errors !== '' ? $errors : 'немає відповіді'));
        }
        return array_values(array_filter((array) ($data['data'] ?? []), 'is_array'));
    }
}
