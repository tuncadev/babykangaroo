<?php
declare(strict_types=1);
namespace BabyKangaroo\Contact;

defined('ABSPATH') || exit;

/**
 * «Звернення»: one private post per contact request, so nothing is lost when mail fails. The values, files,
 * mail result and handling state are post meta; the number BK-1001, BK-1002… comes from its own counter.
 */
final class Requests
{
    public const TYPE = 'bk_contact';
    public const STATES = ['new' => 'Нове', 'progress' => 'В роботі', 'closed' => 'Закрите'];
    private const COUNTER = 'bk_contact_counter';
    private const FIRST = 1000;

    public function __construct(private readonly Storage $storage)
    {
    }

    public function register(): void
    {
        add_action('init', static function (): void {
            $cap = 'manage_woocommerce';
            register_post_type(self::TYPE, [
                'labels' => [
                    'name' => 'Звернення', 'singular_name' => 'Звернення', 'menu_name' => 'Звернення', 'all_items' => 'Усі звернення',
                    'edit_item' => 'Звернення', 'search_items' => 'Шукати звернення', 'not_found' => 'Звернень немає', 'not_found_in_trash' => 'У кошику звернень немає',
                ],
                'public' => false, 'show_ui' => true, 'show_in_menu' => true, 'show_in_rest' => false, 'menu_position' => 56,
                'menu_icon' => 'dashicons-email-alt', 'supports' => ['title'], 'map_meta_cap' => false,
                'capabilities' => [
                    'edit_post' => $cap, 'read_post' => $cap, 'delete_post' => $cap, 'edit_posts' => $cap, 'edit_others_posts' => $cap,
                    'publish_posts' => $cap, 'read_private_posts' => $cap, 'delete_posts' => $cap, 'delete_private_posts' => $cap,
                    'edit_private_posts' => $cap, 'delete_others_posts' => $cap, 'create_posts' => 'do_not_allow',
                ],
            ]);
        });
        add_action('before_delete_post', function (int $id): void {
            if (get_post_type($id) === self::TYPE) {
                $this->storage->deleteRequest((string) get_post_meta($id, '_bk_contact_number', true));
            }
        });
    }

    public function nextNumber(): string
    {
        $next = max(self::FIRST, (int) get_option(self::COUNTER, self::FIRST)) + 1;
        update_option(self::COUNTER, $next, false);
        return 'BK-' . $next;
    }

    /**
     * @param array<string, array{label: string, value: string}> $values
     * @param list<array{name: string, file: string, size: int, mime: string}> $files
     */
    public function create(string $number, string $reason, string $reasonLabel, array $values, array $files, string $page): int
    {
        $id = wp_insert_post([
            'post_type' => self::TYPE,
            'post_status' => 'private',
            'post_title' => sprintf('%s · %s · %s', $number, $reasonLabel, $values['name']['value'] ?? ''),
            'meta_input' => [
                '_bk_contact_number' => $number,
                '_bk_contact_reason' => $reason,
                '_bk_contact_reason_label' => $reasonLabel,
                '_bk_contact_values' => $values,
                '_bk_contact_files' => $files,
                '_bk_contact_page' => $page,
                '_bk_contact_state' => 'new',
                '_bk_contact_mail' => 'pending',
            ],
        ], true);
        return is_wp_error($id) ? 0 : (int) $id;
    }

    /** @return array{number: string, reason: string, reasonLabel: string, values: array<string, array{label: string, value: string}>, files: list<array{name: string, file: string, size: int, mime: string}>, state: string, mail: string}|null */
    public function get(int $id): ?array
    {
        if (get_post_type($id) !== self::TYPE) {
            return null;
        }
        $values = get_post_meta($id, '_bk_contact_values', true);
        $files = get_post_meta($id, '_bk_contact_files', true);
        return [
            'number' => (string) get_post_meta($id, '_bk_contact_number', true),
            'reason' => (string) get_post_meta($id, '_bk_contact_reason', true),
            'reasonLabel' => (string) get_post_meta($id, '_bk_contact_reason_label', true),
            'values' => is_array($values) ? $values : [],
            'files' => is_array($files) ? $files : [],
            'state' => (string) get_post_meta($id, '_bk_contact_state', true) ?: 'new',
            'mail' => (string) get_post_meta($id, '_bk_contact_mail', true),
        ];
    }

    public function setMail(int $id, string $status): void
    {
        update_post_meta($id, '_bk_contact_mail', $status);
    }

    public function setState(int $id, string $state): void
    {
        if (isset(self::STATES[$state])) {
            update_post_meta($id, '_bk_contact_state', $state);
        }
    }
}
