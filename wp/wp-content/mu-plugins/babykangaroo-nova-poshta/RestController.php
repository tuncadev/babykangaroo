<?php
declare(strict_types=1);
namespace BabyKangaroo\NovaPoshta;

defined('ABSPATH') || exit;

/**
 * GET babykangaroo/v1/nova-poshta/cities?query=       up to 15 cities
 * GET babykangaroo/v1/nova-poshta/branches?city=&query=&page=[&weight=&place=&locker=1]
 *     public branch directory, 20 per page. Old weight-only filters are supported.
 *     Checkout requests use checkout=1 and a bounded packed summary from the current Woo cart; missing data yields no matches.
 */
final class RestController
{
    public function __construct(private readonly Directory $directory)
    {
    }

    public function register(): void
    {
        add_action('rest_api_init', function (): void {
            register_rest_route('babykangaroo/v1', '/nova-poshta/cities', ['methods' => 'GET', 'callback' => [$this, 'cities'], 'permission_callback' => '__return_true']);
            register_rest_route('babykangaroo/v1', '/nova-poshta/branches', ['methods' => 'GET', 'callback' => [$this, 'branches'], 'permission_callback' => '__return_true']);
        });
    }

    public function cities(\WP_REST_Request $request): \WP_REST_Response
    {
        $query = trim(mb_substr((string) $request->get_param('query'), 0, 60));
        return $this->cached(['items' => mb_strlen($query) < 2 ? [] : $this->directory->cities($query)]);
    }

    public function branches(\WP_REST_Request $request): \WP_REST_Response|\WP_Error
    {
        $city = (string) $request->get_param('city');
        if (!preg_match('/^[a-f0-9-]{20,40}$/i', $city)) {
            return new \WP_Error('city_required', 'Спочатку оберіть місто.', ['status' => 400]);
        }
        $page = min(100, max(1, (int) $request->get_param('page')));
        $query = trim(mb_substr((string) $request->get_param('query'), 0, 60));
        if ($request->get_param('checkout') === '1') {
            $packed = $this->packedQuery($request->get_param('packed'));
            $response = new \WP_REST_Response($this->directory->branches($city, $query, $page, $packed, true));
            $response->header('Cache-Control', 'private, no-store');
            return $response;
        }
        // Optional parcel from the storefront's cart; the order is checked again on placement (OrderDelivery).
        $weight = min(5000.0, max(0.0, (float) $request->get_param('weight')));
        $parcel = $weight > 0 ? ['weight' => $weight, 'place' => min($weight, max(0.0, (float) ($request->get_param('place') ?? $weight))),
                                 'locker' => $request->get_param('locker') === '1'] : null;
        return $this->cached($this->directory->branches($city, $query, $page, $parcel));
    }

    /** The picker summary is an advisory filter; OrderDelivery independently recomputes the trusted cart. */
    private function packedQuery(mixed $raw): ?array
    {
        if (!is_string($raw) || strlen($raw) > 512) {
            return null;
        }
        $packed = json_decode($raw, true, 4);
        if (!is_array($packed) || !is_int($packed['count'] ?? null) || $packed['count'] < 1
            || !is_array($packed['dimensions'] ?? null) || !array_is_list($packed['dimensions']) || count($packed['dimensions']) !== 3) {
            return null;
        }
        $volumetric = $packed['volumetric'] ?? null;
        if ((!is_int($volumetric) && !is_float($volumetric)) || !is_finite($volumetric) || $volumetric < 0) {
            return null;
        }
        foreach ([$packed['actual'] ?? null, $packed['piece'] ?? null, ...$packed['dimensions']] as $value) {
            if ((!is_int($value) && !is_float($value)) || !is_finite($value) || $value <= 0) {
                return null;
            }
        }
        [$long, $width, $short] = $packed['dimensions'];
        if ($long < $width || $width < $short || $packed['piece'] > max($packed['actual'], $packed['volumetric'])) {
            return null;
        }
        return $packed;
    }

    /** @param array<string, mixed> $data */
    private function cached(array $data): \WP_REST_Response
    {
        $response = new \WP_REST_Response($data);
        $response->header('Cache-Control', 'public, max-age=3600');
        return $response;
    }
}
