<?php
declare(strict_types=1);
namespace BabyKangaroo\Contact;

defined('ABSPATH') || exit;

/**
 * Storefront-only contact endpoints (signed, see Signature):
 *   POST contact/upload  multipart: meta = {upload, reason, name, size, offset, ip}, chunk = file part (≤ 1.5 MB)
 *                        → {upload, received, complete}; the first chunk (upload "") starts a new upload
 *   POST contact/submit  JSON {reason, fields, message, name, phone, email, channel, consent, website, files, ip, page}
 *                        → {number}; 422 {code: invalid, data: {errors: {field: message}}}
 * The visitor IP is used only as a salted hash for rate limits and never stored.
 */
final class RestController
{
    private const NAMESPACE = 'babykangaroo/v1';
    private const MB = 1048576;
    private const CHUNK_MAX = 1572864;

    public function __construct(
        private readonly Reasons $reasons,
        private readonly Signature $signature,
        private readonly RateLimiter $limits,
        private readonly Storage $storage,
        private readonly Requests $requests,
        private readonly Mailer $mailer,
    ) {
    }

    public function register(): void
    {
        add_action('rest_api_init', function (): void {
            register_rest_route(self::NAMESPACE, '/contact/upload', ['methods' => 'POST', 'callback' => [$this, 'upload'], 'permission_callback' => [$this->signature, 'validUpload']]);
            register_rest_route(self::NAMESPACE, '/contact/submit', ['methods' => 'POST', 'callback' => [$this, 'submit'], 'permission_callback' => [$this->signature, 'validJson']]);
        });
    }

    public function upload(\WP_REST_Request $request): \WP_REST_Response|\WP_Error
    {
        $meta = json_decode((string) $request->get_param('meta'), true);
        if (!is_array($meta)) {
            return $this->error('bad_request', 'Некоректний запит.', 400);
        }
        $ip = (string) ($meta['ip'] ?? '');
        if ($this->limits->blocked('upload', $ip)) {
            return $this->error('too_many', 'Забагато файлів за короткий час. Спробуйте пізніше.', 429);
        }
        $this->limits->hit('upload', $ip);
        $reasonId = (string) ($meta['reason'] ?? '');
        $reason = $this->reasons->get($reasonId);
        $name = sanitize_text_field((string) ($meta['name'] ?? ''));
        $size = (int) ($meta['size'] ?? 0);
        $offset = (int) ($meta['offset'] ?? -1);
        if ($reason === null || $reason['attachments']['max'] < 1) {
            return $this->error('no_files', 'Для цієї теми файли не потрібні.', 400);
        }
        if ($name === '' || !$this->reasons->acceptsFile($reason, $name)) {
            return $this->error('file_type', "{$name}: цей формат не підходить.", 422);
        }
        if ($size < 1 || $size > $reason['attachments']['mb'] * self::MB) {
            return $this->error('file_size', sprintf('%s: більше %d МБ.', $name, $reason['attachments']['mb']), 422);
        }
        $chunk = $request->get_file_params()['chunk'];
        if ((int) $chunk['size'] > self::CHUNK_MAX) {
            return $this->error('chunk_size', 'Некоректний запит.', 400);
        }
        $id = (string) ($meta['upload'] ?? '');
        if ($id === '') {
            if ($offset !== 0) {
                return $this->error('bad_request', 'Некоректний запит.', 400);
            }
            $id = $this->storage->start($reasonId, $name, $size);
        }
        $existing = $this->storage->upload($id);
        if ($existing === null || $existing['reason'] !== $reasonId || $existing['name'] !== $name || $existing['size'] !== $size) {
            return $this->error('upload_missing', 'Завантаження перервалося. Додайте файл ще раз.', 409);
        }
        $upload = $this->storage->append($id, $offset, (string) $chunk['tmp_name']);
        if ($upload === null) {
            $this->storage->discard($id);
            return $this->error('upload_failed', "{$name}: не вдалося завантажити. Додайте файл ще раз.", 409);
        }
        if ($upload['complete'] && $upload['mime'] !== '' && !$this->reasons->acceptsFile($reason, $name, $upload['mime'])) {
            $this->storage->discard($id);
            return $this->error('file_type', "{$name}: вміст файлу не відповідає формату.", 422);
        }
        return new \WP_REST_Response(['upload' => $id, 'received' => $upload['received'], 'complete' => $upload['complete']]);
    }

    public function submit(\WP_REST_Request $request): \WP_REST_Response|\WP_Error
    {
        $input = json_decode($request->get_body(), true);
        if (!is_array($input)) {
            return $this->error('bad_request', 'Некоректний запит.', 400);
        }
        $ip = (string) ($input['ip'] ?? '');
        if ($this->limits->blocked('submit', $ip)) {
            return $this->error('too_many', 'Забагато звернень за годину. Спробуйте пізніше або зателефонуйте нам.', 429);
        }
        // Honeypot: a bot filled the hidden field. Answer as if all went well, store and send nothing.
        if (trim((string) ($input['website'] ?? '')) !== '') {
            return new \WP_REST_Response(['number' => '']);
        }
        $reasonId = (string) ($input['reason'] ?? '');
        $reason = $this->reasons->get($reasonId);
        if ($reason === null) {
            return $this->invalid(['reason' => 'Оберіть тему звернення.']);
        }
        [$values, $errors] = $this->reasons->validate($reason, $input);
        if (($input['consent'] ?? false) !== true) {
            $errors['consent'] = 'Потрібна ваша згода, щоб ми могли відповісти.';
        }
        $ids = array_values(array_unique(array_filter(array_map('strval', is_array($input['files'] ?? null) ? $input['files'] : []))));
        $limits = $reason['attachments'];
        $ready = array_filter($ids, function (string $id) use ($reasonId): bool {
            $upload = $this->storage->upload($id);
            return $upload !== null && $upload['complete'] && $upload['reason'] === $reasonId;
        });
        if (count($ready) !== count($ids) || count($ids) > $limits['max']) {
            $errors['files'] = 'Деякі файли не завантажилися. Додайте їх ще раз.';
        } elseif (count($ids) < $limits['min']) {
            $errors['files'] = 'Додайте хоча б одне фото.';
        }
        if ($errors) {
            return $this->invalid($errors);
        }
        $this->limits->hit('submit', $ip);

        $number = $this->requests->nextNumber();
        $files = $this->storage->claim($ids, $number);
        $page = esc_url_raw((string) ($input['page'] ?? ''));
        $id = $this->requests->create($number, $reasonId, $reason['label'], $values, $files, $page);
        if ($id === 0) {
            return $this->error('save_failed', 'Не вдалося зберегти звернення. Спробуйте ще раз або зателефонуйте нам.', 500);
        }
        $saved = $this->requests->get($id);
        $shop = $saved !== null && $this->mailer->notifyShop($id, $saved);
        $customer = $saved !== null && $this->mailer->confirmCustomer($saved);
        $this->requests->setMail($id, $shop ? ($customer ? 'sent' : 'customer_failed') : 'failed');
        return new \WP_REST_Response(['number' => $number]);
    }

    /** @param array<string, string> $errors */
    private function invalid(array $errors): \WP_Error
    {
        return new \WP_Error('invalid', 'Перевірте форму.', ['status' => 422, 'errors' => $errors]);
    }

    private function error(string $code, string $message, int $status): \WP_Error
    {
        return new \WP_Error($code, $message, ['status' => $status]);
    }
}
