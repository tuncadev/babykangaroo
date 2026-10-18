<?php
declare(strict_types=1);
namespace BabyKangaroo\Contact;

defined('ABSPATH') || exit;

/**
 * wp-admin → «Звернення»: list columns (number, theme, customer, state, mail), the request's details and files on
 * the edit screen, a handling state, and file downloads streamed through admin-post (files are never public).
 */
final class AdminScreen
{
    private const MAIL = ['sent' => 'Надіслано', 'customer_failed' => 'Магазину — так, клієнту — ні', 'failed' => 'Не надіслано', 'pending' => 'Очікує'];

    public function __construct(private readonly Requests $requests, private readonly Storage $storage)
    {
    }

    public function register(): void
    {
        $type = Requests::TYPE;
        add_filter("manage_{$type}_posts_columns", [$this, 'columns']);
        add_action("manage_{$type}_posts_custom_column", [$this, 'column'], 10, 2);
        add_filter("post_row_actions", [$this, 'rowActions'], 10, 2);
        add_action('add_meta_boxes_' . $type, function (): void {
            add_meta_box('bk-contact-details', 'Звернення', [$this, 'details'], Requests::TYPE, 'normal', 'high');
            add_meta_box('bk-contact-state', 'Стан', [$this, 'state'], Requests::TYPE, 'side', 'high');
        });
        add_action('save_post_' . $type, [$this, 'save']);
        add_action('admin_post_bk_contact_file', [$this, 'download']);
    }

    /** @param array<string, string> $columns */
    public function columns(array $columns): array
    {
        return ['cb' => $columns['cb'] ?? '', 'title' => 'Звернення', 'bk_state' => 'Стан', 'bk_mail' => 'Лист', 'date' => 'Дата'];
    }

    public function column(string $column, int $id): void
    {
        $request = $this->requests->get($id);
        if ($request === null) {
            return;
        }
        if ($column === 'bk_state') {
            echo esc_html(Requests::STATES[$request['state']] ?? $request['state']);
        } elseif ($column === 'bk_mail') {
            echo esc_html(self::MAIL[$request['mail']] ?? $request['mail']);
        }
    }

    /** @param array<string, string> $actions */
    public function rowActions(array $actions, \WP_Post $post): array
    {
        if ($post->post_type === Requests::TYPE) {
            unset($actions['inline hide-if-no-js']);
        }
        return $actions;
    }

    public function details(\WP_Post $post): void
    {
        $request = $this->requests->get($post->ID);
        if ($request === null) {
            return;
        }
        echo '<table class="widefat striped"><tbody>';
        printf('<tr><th style="width:200px">Тема</th><td>%s</td></tr>', esc_html($request['reasonLabel']));
        foreach ($request['values'] as $key => $row) {
            $value = esc_html($row['value']);
            if ($key === 'email') {
                $value = sprintf('<a href="mailto:%1$s">%1$s</a>', esc_attr($row['value']));
            } elseif ($key === 'phone') {
                $value = sprintf('<a href="tel:%1$s">%1$s</a>', esc_attr($row['value']));
            } elseif ($key === 'message') {
                $value = nl2br($value);
            }
            printf('<tr><th>%s</th><td>%s</td></tr>', esc_html($row['label']), $value);
        }
        echo '</tbody></table>';
        if ($request['files']) {
            echo '<h4>Файли</h4><ul>';
            foreach ($request['files'] as $index => $file) {
                $url = wp_nonce_url(admin_url('admin-post.php?action=bk_contact_file&post=' . $post->ID . '&file=' . $index), 'bk_contact_file_' . $post->ID);
                printf('<li><a href="%s">%s</a> (%s)</li>', esc_url($url), esc_html($file['name']), esc_html(size_format($file['size'])));
            }
            echo '</ul>';
        }
        $page = (string) get_post_meta($post->ID, '_bk_contact_page', true);
        if ($page !== '') {
            printf('<p class="description">Надіслано зі сторінки %s</p>', esc_html($page));
        }
    }

    public function state(\WP_Post $post): void
    {
        $request = $this->requests->get($post->ID);
        wp_nonce_field('bk_contact_state', 'bk_contact_state_nonce');
        echo '<p><select name="bk_contact_state" style="width:100%">';
        foreach (Requests::STATES as $key => $label) {
            printf('<option value="%s"%s>%s</option>', esc_attr($key), selected($request['state'] ?? 'new', $key, false), esc_html($label));
        }
        echo '</select></p>';
        printf('<p>Лист: %s</p>', esc_html(self::MAIL[$request['mail'] ?? ''] ?? '—'));
        echo '<p class="description">Збережіть кнопкою «Оновити».</p>';
    }

    public function save(int $id): void
    {
        if (!isset($_POST['bk_contact_state_nonce']) || !wp_verify_nonce(sanitize_text_field(wp_unslash($_POST['bk_contact_state_nonce'])), 'bk_contact_state') || !current_user_can('manage_woocommerce')) {
            return;
        }
        $this->requests->setState($id, sanitize_key(wp_unslash($_POST['bk_contact_state'] ?? '')));
    }

    public function download(): void
    {
        $id = absint($_GET['post'] ?? 0);
        $index = absint($_GET['file'] ?? 0);
        if (!current_user_can('manage_woocommerce') || !wp_verify_nonce(sanitize_text_field(wp_unslash($_GET['_wpnonce'] ?? '')), 'bk_contact_file_' . $id)) {
            wp_die('Недостатньо прав.', 403);
        }
        $file = $this->requests->get($id)['files'][$index] ?? null;
        $path = $file ? $this->storage->path($file['file']) : '';
        if ($path === '') {
            wp_die('Файл не знайдено.', 404);
        }
        nocache_headers();
        header('Content-Type: application/octet-stream');
        header('Content-Length: ' . filesize($path));
        header("Content-Disposition: attachment; filename*=UTF-8''" . rawurlencode($file['name']));
        header('X-Content-Type-Options: nosniff');
        readfile($path);
        exit;
    }
}
