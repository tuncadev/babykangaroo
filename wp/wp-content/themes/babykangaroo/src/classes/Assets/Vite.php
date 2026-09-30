<?php
declare(strict_types=1);

namespace BabyKangaroo\Classes\Assets;

final class Vite
{
    /** @var array<string, true> */
    private array $moduleHandles = [];

    public function __construct(
        private readonly string $directory,
        private readonly string $uri,
    ) {
    }

    public function enqueue(string $entry, string $handle): void
    {
        $dev = $this->developmentOrigin();
        if ($dev !== null) {
            $this->enqueueModule('babykangaroo-vite-client', $dev . '/@vite/client');
            $this->enqueueModule($handle, $dev . '/' . $entry, ['babykangaroo-vite-client']);
            return;
        }

        $manifestPath = $this->directory . '/dist/manifest.json';
        if (!is_readable($manifestPath)) {
            return;
        }

        $manifest = json_decode((string) file_get_contents($manifestPath), true);
        if (!is_array($manifest) || !isset($manifest[$entry]['file'])) {
            return;
        }

        $visited = [];
        $this->enqueueStyles($entry, $manifest, $visited);
        $this->enqueueModule($handle, $this->uri . '/dist/' . $manifest[$entry]['file']);
    }

    public function moduleTag(string $tag, string $handle, string $src): string
    {
        if (!isset($this->moduleHandles[$handle])) {
            return $tag;
        }

        // Preserve attributes added by WordPress or other plugins.
        $processor = new \WP_HTML_Tag_Processor($tag);
        if ($processor->next_tag('SCRIPT')) {
            $processor->set_attribute('type', 'module');
            return $processor->get_updated_html();
        }
        return $tag;
    }

    private function enqueueModule(string $handle, string $src, array $dependencies = []): void
    {
        $this->moduleHandles[$handle] = true;
        wp_enqueue_script($handle, $src, $dependencies, null, ['in_footer' => true]);
    }

    private function enqueueStyles(string $entry, array $manifest, array &$visited): void
    {
        if (isset($visited[$entry]) || !isset($manifest[$entry])) {
            return;
        }
        $visited[$entry] = true;
        $chunk = $manifest[$entry];

        foreach ($chunk['css'] ?? [] as $file) {
            wp_enqueue_style('babykangaroo-' . md5($file), $this->uri . '/dist/' . $file, [], null);
        }
        foreach ($chunk['imports'] ?? [] as $import) {
            $this->enqueueStyles($import, $manifest, $visited);
        }
    }

    private function developmentOrigin(): ?string
    {
        // A stray deployed hot file must never enable development assets on its own.
        if (!defined('BABYKANGAROO_VITE_DEV') || BABYKANGAROO_VITE_DEV !== true) {
            return null;
        }
        $hotFile = $this->directory . '/vite.hot';
        if (!is_readable($hotFile)) {
            return null;
        }

        $origin = trim((string) file_get_contents($hotFile));
        $parts = wp_parse_url($origin);
        if (!is_array($parts) || empty($parts['host'])
            || !in_array($parts['scheme'] ?? '', ['http', 'https'], true)
            || isset($parts['user']) || isset($parts['pass'])
            || isset($parts['query']) || isset($parts['fragment'])) {
            return null;
        }
        if (is_ssl() && $parts['scheme'] !== 'https') {
            return null;
        }
        return untrailingslashit(esc_url_raw($origin, ['http', 'https']));
    }
}
