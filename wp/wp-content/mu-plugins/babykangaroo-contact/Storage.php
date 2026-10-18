<?php
declare(strict_types=1);
namespace BabyKangaroo\Contact;

defined('ABSPATH') || exit;

/**
 * Attachment files. Chunks arrive one by one (each under PHP's 2 MB upload limit on the host) and are appended to
 * tmp/<upload id>.part; a submitted request moves its files into <request number>/. Files live outside the web
 * root when possible (production: <site>/shared/contact-files; BK_CONTACT_FILES_DIR overrides), otherwise in a
 * denied uploads folder with unguessable names. Admins download them through AdminScreen only.
 */
final class Storage
{
    private const UPLOAD_TTL = DAY_IN_SECONDS;
    private const CRON = 'bk_contact_cleanup';

    public function register(): void
    {
        add_action(self::CRON, [$this, 'cleanup']);
        add_action('init', static function (): void {
            if (!wp_next_scheduled(self::CRON)) {
                wp_schedule_event(time() + HOUR_IN_SECONDS, 'daily', self::CRON);
            }
        });
    }

    public function root(): string
    {
        if (defined('BK_CONTACT_FILES_DIR') && is_string(BK_CONTACT_FILES_DIR) && BK_CONTACT_FILES_DIR !== '') {
            $root = BK_CONTACT_FILES_DIR;
        } elseif (is_dir(dirname(ABSPATH) . '/shared')) {
            $root = dirname(ABSPATH) . '/shared/contact-files';
        } else {
            $root = wp_upload_dir(null, false)['basedir'] . '/bk-contact-' . substr(hash_hmac('sha256', 'contact-files', wp_salt('auth')), 0, 24);
        }
        $root = untrailingslashit($root);
        if (!is_dir($root)) {
            wp_mkdir_p($root);
            file_put_contents($root . '/index.php', "<?php\n// Silence.\n");
            file_put_contents($root . '/.htaccess', "Require all denied\n");
        }
        return $root;
    }

    /** Starts a new upload and returns its id. */
    public function start(string $reason, string $name, int $size): string
    {
        $id = bin2hex(random_bytes(16));
        wp_mkdir_p($this->root() . '/tmp');
        set_transient($this->key($id), ['reason' => $reason, 'name' => $name, 'size' => $size, 'received' => 0, 'mime' => '', 'complete' => false], self::UPLOAD_TTL);
        return $id;
    }

    /** @return array{reason: string, name: string, size: int, received: int, mime: string, complete: bool}|null */
    public function upload(string $id): ?array
    {
        if (!preg_match('/^[a-f0-9]{32}$/', $id)) {
            return null;
        }
        $upload = get_transient($this->key($id));
        return is_array($upload) ? $upload : null;
    }

    /** Appends one chunk; returns the updated upload, or null when the offset or size does not match. */
    public function append(string $id, int $offset, string $chunkFile): ?array
    {
        $upload = $this->upload($id);
        $bytes = (int) filesize($chunkFile);
        if ($upload === null || $upload['complete'] || $offset !== $upload['received'] || $bytes < 1 || $offset + $bytes > $upload['size']) {
            return null;
        }
        $part = $this->part($id);
        $data = file_get_contents($chunkFile);
        if ($data === false || file_put_contents($part, $data, FILE_APPEND | LOCK_EX) !== $bytes) {
            return null;
        }
        $upload['received'] += $bytes;
        if ($upload['received'] === $upload['size']) {
            $upload['complete'] = true;
            $upload['mime'] = $this->mime($part);
        }
        set_transient($this->key($id), $upload, self::UPLOAD_TTL);
        return $upload;
    }

    public function discard(string $id): void
    {
        delete_transient($this->key($id));
        if (is_file($this->part($id))) {
            unlink($this->part($id));
        }
    }

    /**
     * Moves finished uploads into the request's folder.
     * @param list<string> $ids
     * @return list<array{name: string, file: string, size: int, mime: string}>
     */
    public function claim(array $ids, string $number): array
    {
        $dir = $this->root() . '/' . $number;
        wp_mkdir_p($dir);
        $files = [];
        foreach (array_values($ids) as $index => $id) {
            $upload = $this->upload($id);
            if ($upload === null || !$upload['complete']) {
                continue;
            }
            $name = sanitize_file_name($upload['name']) ?: 'file';
            $file = sprintf('%02d-%s', $index + 1, $name);
            if (rename($this->part($id), $dir . '/' . $file)) {
                $files[] = ['name' => $upload['name'], 'file' => $number . '/' . $file, 'size' => $upload['size'], 'mime' => $upload['mime']];
            }
            delete_transient($this->key($id));
        }
        return $files;
    }

    /** Absolute path of a stored file, or "" when it is missing or outside the storage root. */
    public function path(string $relative): string
    {
        $root = realpath($this->root());
        $path = realpath($this->root() . '/' . $relative);
        return $root !== false && $path !== false && str_starts_with($path, $root . DIRECTORY_SEPARATOR) && is_file($path) ? $path : '';
    }

    public function deleteRequest(string $number): void
    {
        $dir = $this->root() . '/' . $number;
        if ($number === '' || !is_dir($dir)) {
            return;
        }
        foreach (glob($dir . '/*') ?: [] as $file) {
            if (is_file($file)) {
                unlink($file);
            }
        }
        rmdir($dir);
    }

    /** Daily: removes chunks of uploads that were never submitted. */
    public function cleanup(): void
    {
        foreach (glob($this->root() . '/tmp/*.part') ?: [] as $file) {
            if (filemtime($file) < time() - self::UPLOAD_TTL) {
                unlink($file);
            }
        }
    }

    private function mime(string $path): string
    {
        if (!function_exists('finfo_open')) {
            return '';
        }
        $info = finfo_open(FILEINFO_MIME_TYPE);
        $mime = $info ? finfo_file($info, $path) : false;
        return is_string($mime) ? $mime : '';
    }

    private function part(string $id): string
    {
        return $this->root() . '/tmp/' . $id . '.part';
    }

    private function key(string $id): string
    {
        return 'bk_contact_upload_' . $id;
    }
}
