<?php
declare(strict_types=1);
namespace BabyKangaroo\Insights\Admin;

use BabyKangaroo\Insights\Filters;

defined('ABSPATH') || exit;

/** «Product Analytics» menu: one WordPress page per screen, CSV export, settings actions and the live-visitors feed. */
final class Menu
{
    /** @var array<string, Page> */
    private array $pages = [];
    private SettingsPage $settings;
    private IgPage $ig;

    public function __construct(private readonly Services $services)
    {
        $this->settings = new SettingsPage($services);
        $this->ig = new IgPage($services->igLinks);
        foreach ([new DashboardPage($services), new SourcesPage($services), new PostsPage($services), new AiPage($services), new PagesPage($services), new OrdersPage($services), new ProductsPage($services), new SecurityPage($services), new LinksPage(), $this->ig, $this->settings] as $page) {
            $this->pages[$page->slug()] = $page;
            Ui::$pages[$page->slug()] = $page->title();
        }
    }

    public function register(): void
    {
        add_action('admin_menu', [$this, 'menu']);
        add_action('admin_post_bk_insights_save', [$this->settings, 'save']);
        add_action('admin_post_bk_insights_purge', [$this->settings, 'purge']);
        $this->ig->register();
        add_action('admin_post_bk_insights_export', [$this, 'export']);
        add_action('wp_ajax_bk_insights_live', [$this, 'live']);
    }

    public function menu(): void
    {
        $top = array_key_first($this->pages);
        add_menu_page('Product Analytics', 'Product Analytics', Ui::CAPABILITY, $top, fn () => $this->render($top), 'dashicons-chart-area', 56);
        foreach ($this->pages as $slug => $page) {
            add_submenu_page($top, $page->title() . ' — Product Analytics', $page->title(), Ui::CAPABILITY, $slug, fn () => $this->render($slug));
        }
    }

    private function render(string $slug): void
    {
        if (!current_user_can(Ui::CAPABILITY)) { wp_die('Недостатньо прав.', '', ['response' => 403]); }
        $this->pages[$slug]->render(new Filters($_GET));
    }

    public function export(): void
    {
        if (!current_user_can(Ui::CAPABILITY)) { wp_die('Недостатньо прав.', '', ['response' => 403]); }
        check_admin_referer('bk_insights_export');
        $page = $this->pages[sanitize_key((string) ($_GET['report'] ?? ''))] ?? null;
        $filters = new Filters($_GET);
        $report = $page?->report($filters);
        if (!$report) { wp_die('Для цього розділу немає експорту.', '', ['response' => 404]); }
        Ui::csv($report, $filters);
    }

    public function live(): void
    {
        if (!current_user_can(Ui::CAPABILITY)) { wp_send_json_error(null, 403); }
        check_ajax_referer('bk_insights_live');
        wp_send_json_success($this->services->live->snapshot());
    }
}
