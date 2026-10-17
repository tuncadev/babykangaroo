<?php
declare(strict_types=1);
namespace BabyKangaroo\Business;

defined('ABSPATH') || exit;

/** GET babykangaroo/v1/business — the published business details (all public by design). */
final class RestController
{
    public function __construct(private readonly Details $details)
    {
    }

    public function register(): void
    {
        add_action('rest_api_init', function (): void {
            register_rest_route('babykangaroo/v1', '/business', ['methods' => 'GET', 'callback' => [$this, 'show'], 'permission_callback' => '__return_true']);
        });
    }

    public function show(): \WP_REST_Response
    {
        return new \WP_REST_Response($this->details->toPublic());
    }
}
