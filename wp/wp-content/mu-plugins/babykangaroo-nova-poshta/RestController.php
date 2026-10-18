<?php
declare(strict_types=1);
namespace BabyKangaroo\NovaPoshta;

defined('ABSPATH') || exit;

/**
 * GET babykangaroo/v1/nova-poshta/cities?query=       up to 15 cities
 * GET babykangaroo/v1/nova-poshta/branches?city=&query=&page=[&weight=&place=&locker=1]
 *     branches and parcel lockers, 20 per page; with a parcel (kg total, heaviest box, fits a locker) only those that take it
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
        // Optional parcel from the storefront's cart; the order is checked again on placement (OrderDelivery).
        $weight = min(5000.0, max(0.0, (float) $request->get_param('weight')));
        $parcel = $weight > 0 ? ['weight' => $weight, 'place' => min($weight, max(0.0, (float) ($request->get_param('place') ?? $weight))),
                                 'locker' => $request->get_param('locker') === '1'] : null;
        return $this->cached($this->directory->branches($city, trim(mb_substr((string) $request->get_param('query'), 0, 60)), $page, $parcel));
    }

    /** @param array<string, mixed> $data */
    private function cached(array $data): \WP_REST_Response
    {
        $response = new \WP_REST_Response($data);
        $response->header('Cache-Control', 'public, max-age=3600');
        return $response;
    }
}
