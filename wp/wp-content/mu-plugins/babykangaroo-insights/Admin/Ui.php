<?php
declare(strict_types=1);
namespace BabyKangaroo\Insights\Admin;

use BabyKangaroo\Insights\Filters;
use BabyKangaroo\Insights\Sources;

defined('ABSPATH') || exit;

/** Shared look of the Product Analytics screens: header and navigation, filter bar, KPI cards, charts, tables, CSV. */
final class Ui
{
    public const CAPABILITY = 'manage_woocommerce';

    /** @var array<string, string> slug => menu title, filled by Menu */
    public static array $pages = [];

    public static function url(string $slug, array $args = []): string
    {
        return add_query_arg(array_merge(['page' => $slug], $args), admin_url('admin.php'));
    }

    public static function open(string $slug, string $title, string $subtitle): void
    {
        echo '<div class="wrap bk-insights">';
        self::styles();
        echo '<header class="bki-head"><div><span class="bki-kicker">Product Analytics</span><h1>' . esc_html($title) . '</h1><p>' . esc_html($subtitle) . '</p></div></header>';
        echo '<nav class="bki-nav" aria-label="Розділи аналітики">';
        foreach (self::$pages as $page => $label) {
            echo '<a href="' . esc_url(self::url($page)) . '" class="' . ($page === $slug ? 'is-active' : '') . '">' . esc_html($label) . '</a>';
        }
        echo '</nav>';
    }

    public static function close(): void
    {
        echo '<p class="bki-foot">Лише агреговані лічильники: без cookies аналітики, ідентифікаторів відвідувачів і збережених IP-адрес.</p></div>';
        self::script();
    }

    /**
     * Date range and dimension filters as one GET form.
     * @param array<string, array<string, string>|string> $fields filter key => options (value => label) or 'text'
     */
    public static function filters(string $slug, Filters $filters, array $fields, bool $export = true): void
    {
        echo '<form class="bki-filters" method="get" action="' . esc_url(admin_url('admin.php')) . '"><input type="hidden" name="page" value="' . esc_attr($slug) . '">';
        echo '<div class="bki-presets">';
        foreach (Filters::PRESETS as $key => $label) {
            echo '<a class="' . ($filters->preset === (string) $key ? 'is-active' : '') . '" href="' . esc_url(self::url($slug, array_merge(array_diff_key($filters->args(), ['from' => 1, 'to' => 1]), ['range' => $key]))) . '">' . esc_html($label) . '</a>';
        }
        echo '</div><div class="bki-filter-row">';
        echo '<label><span>Від</span><input type="date" name="from" value="' . esc_attr($filters->from) . '" max="' . esc_attr(wp_date('Y-m-d')) . '"></label>';
        echo '<label><span>До</span><input type="date" name="to" value="' . esc_attr($filters->to) . '" max="' . esc_attr(wp_date('Y-m-d')) . '"></label>';
        $labels = ['group' => 'Група', 'source' => 'Джерело', 'device' => 'Пристрій', 'campaign' => 'Кампанія', 'content' => 'Пост', 'landing' => 'Сторінка містить', 'status' => 'Перевірка', 'botgroup' => 'Тип бота', 'pattern' => 'Тип атаки', 'by' => 'Групувати за'];
        foreach ($fields as $key => $options) {
            echo '<label><span>' . esc_html($labels[$key] ?? $key) . '</span>';
            if ($options === 'text') {
                echo '<input type="search" name="' . esc_attr($key) . '" value="' . esc_attr($filters->get($key)) . '" placeholder="/product/…">';
            } else {
                echo '<select name="' . esc_attr($key) . '">' . ($key === 'by' ? '' : '<option value="">Усі</option>');
                foreach ($options as $value => $label) {
                    echo '<option value="' . esc_attr((string) $value) . '" ' . selected($filters->get($key, $key === 'by' ? (string) array_key_first($options) : ''), (string) $value, false) . '>' . esc_html($label) . '</option>';
                }
                echo '</select>';
            }
            echo '</label>';
        }
        echo '<div class="bki-filter-actions"><button class="button button-primary">Застосувати</button><a class="button" href="' . esc_url(self::url($slug)) . '">Скинути</a>';
        if ($export) {
            $url = wp_nonce_url(add_query_arg(array_merge(['action' => 'bk_insights_export', 'report' => $slug], $filters->args()), admin_url('admin-post.php')), 'bk_insights_export');
            echo '<a class="button bki-export" href="' . esc_url($url) . '"><span class="dashicons dashicons-download"></span> CSV</a>';
        }
        echo '</div></div><p class="bki-range">' . esc_html($filters->label()) . ' · ' . esc_html(sprintf(_n('%d день', '%d днів', $filters->days()), $filters->days())) . '</p></form>';
    }

    /** @param list<array{label: string, value: float|int, previous?: float|int|null, icon: string, format?: string, hint?: string, tone?: string}> $cards */
    public static function cards(array $cards): void
    {
        echo '<section class="bki-cards">';
        foreach ($cards as $card) {
            $format = $card['format'] ?? 'int';
            $delta = '';
            if (isset($card['previous'])) {
                $previous = (float) $card['previous'];
                $change = $previous > 0 ? ((float) $card['value'] - $previous) / $previous * 100 : ((float) $card['value'] > 0 ? 100 : 0);
                $class = $change > 0.5 ? 'up' : ($change < -0.5 ? 'down' : 'flat');
                $delta = '<em class="bki-delta bki-delta--' . $class . '" title="Попередній період: ' . esc_attr(self::number($previous, $format)) . '">' . ($change > 0 ? '+' : '') . esc_html(number_format_i18n($change, 0)) . '%</em>';
            }
            echo '<article class="bki-card' . (isset($card['tone']) ? ' bki-card--' . esc_attr($card['tone']) : '') . '"' . (isset($card['hint']) ? ' title="' . esc_attr($card['hint']) . '"' : '') . '><span class="dashicons dashicons-' . esc_attr($card['icon']) . '"></span>'
                . '<b>' . esc_html(self::number($card['value'], $format)) . '</b><small>' . esc_html($card['label']) . '</small>' . $delta . '</article>';
        }
        echo '</section>';
    }

    public static function number(float|int $value, string $format = 'int'): string
    {
        return match ($format) {
            'money' => number_format_i18n((float) $value, 0) . ' ₴',
            'pct' => number_format_i18n((float) $value, 1) . '%',
            default => number_format_i18n((float) $value),
        };
    }

    /**
     * Stacked daily bars.
     * @param array<string, array<string, int>> $series day => [key => value]
     * @param array<string, array{0: string, 1: string}> $keys key => [label, colour]
     */
    public static function chart(string $title, array $series, array $keys): void
    {
        $totals = array_map('array_sum', $series);
        $max = max([1, ...array_values($totals)]);
        $used = array_filter($keys, static fn (string $key): bool => (bool) array_sum(array_column($series, $key)), ARRAY_FILTER_USE_KEY);
        echo '<section class="bki-panel"><div class="bki-panel__head"><h2>' . esc_html($title) . '</h2><span class="bki-legend">';
        foreach ($used as [$label, $colour]) { echo '<i style="background:' . esc_attr($colour) . '"></i>' . esc_html($label); }
        echo '</span></div>';
        if (!array_sum($totals)) {
            echo '<p class="bki-empty">За цей період ще немає даних.</p></section>';
            return;
        }
        $width = 100 / max(1, count($series));
        echo '<svg class="bki-chart" viewBox="0 0 100 40" preserveAspectRatio="none" role="img" aria-label="' . esc_attr($title) . '">';
        $i = 0;
        foreach ($series as $day => $values) {
            $y = 40;
            $tip = wp_date('j M', strtotime($day)) . ': ' . number_format_i18n($totals[$day]);
            foreach ($used as $key => [$label, $colour]) {
                $value = (int) ($values[$key] ?? 0);
                if (!$value) { continue; }
                $height = $value / $max * 38;
                $y -= $height;
                $tip .= "\n" . $label . ': ' . number_format_i18n($value);
                printf('<rect x="%.3f" y="%.3f" width="%.3f" height="%.3f" fill="%s"></rect>', $i * $width + $width * 0.12, $y, $width * 0.76, $height, esc_attr($colour));
            }
            printf('<rect class="bki-hit" x="%.3f" y="0" width="%.3f" height="40"><title>%s</title></rect>', $i * $width, $width, esc_html($tip));
            $i++;
        }
        $days = array_keys($series);
        echo '</svg><div class="bki-axis"><span>' . esc_html(wp_date('j M', strtotime($days[0]))) . '</span><span>' . esc_html(wp_date('j M', strtotime((string) end($days)))) . '</span></div></section>';
    }

    /**
     * Sortable table with a totals row.
     * @param array<string, array{label: string, type?: string, total?: bool}> $columns types: text, int, pct, money, share, source, group, botgroup, status, path, date, device, link
     * @param list<array<string, mixed>> $rows
     */
    public static function table(string $title, array $columns, array $rows, string $hint = '', string $empty = 'За цей період ще немає даних.'): void
    {
        echo '<section class="bki-panel"><div class="bki-panel__head"><h2>' . esc_html($title) . '</h2>' . ($rows ? '<span class="bki-count">' . esc_html(number_format_i18n(count($rows))) . ' рядків</span>' : '') . '</div>';
        if ($hint) { echo '<p class="bki-hint">' . esc_html($hint) . '</p>'; }
        if (!$rows) {
            echo '<p class="bki-empty">' . esc_html($empty) . '</p></section>';
            return;
        }
        echo '<div class="bki-scroll"><table class="bki-table" data-bki-sort><thead><tr>';
        foreach ($columns as $column) {
            $numeric = in_array($column['type'] ?? 'text', ['int', 'pct', 'money', 'share'], true);
            echo '<th class="' . ($numeric ? 'num' : '') . '" data-type="' . ($numeric ? 'num' : 'text') . '" tabindex="0">' . esc_html($column['label']) . '</th>';
        }
        echo '</tr></thead><tbody>';
        $totals = [];
        foreach ($rows as $row) {
            echo '<tr>';
            foreach ($columns as $key => $column) {
                $value = $row[$key] ?? '';
                if (!empty($column['total'])) { $totals[$key] = ($totals[$key] ?? 0) + (float) $value; }
                echo self::cell($column['type'] ?? 'text', $value, $row);
            }
            echo '</tr>';
        }
        echo '</tbody>';
        if ($totals) {
            echo '<tfoot><tr>';
            $first = true;
            foreach ($columns as $key => $column) {
                echo isset($totals[$key]) ? '<td class="num">' . esc_html(self::number($totals[$key], ($column['type'] ?? '') === 'money' ? 'money' : 'int')) . '</td>' : '<td>' . ($first ? 'Разом' : '') . '</td>';
                $first = false;
            }
            echo '</tr></tfoot>';
        }
        echo '</table></div></section>';
    }

    private static function cell(string $type, mixed $value, array $row): string
    {
        $sort = is_numeric($value) ? ' data-sort="' . esc_attr((string) $value) . '"' : '';
        return match ($type) {
            'int' => '<td class="num"' . $sort . '>' . esc_html(number_format_i18n((float) $value)) . '</td>',
            'money' => '<td class="num"' . $sort . '>' . esc_html(self::number((float) $value, 'money')) . '</td>',
            'pct' => '<td class="num"' . $sort . '>' . esc_html(self::number((float) $value, 'pct')) . '</td>',
            'share' => '<td class="num"' . $sort . '><span class="bki-bar"><i style="width:' . esc_attr((string) min(100, max(0, (float) $value))) . '%"></i></span>' . esc_html(self::number((float) $value, 'pct')) . '</td>',
            'source' => '<td>' . self::sourceBadge((string) $value, (string) ($row['group'] ?? '')) . '</td>',
            'group' => '<td>' . self::groupBadge((string) $value) . '</td>',
            'botgroup' => '<td><span class="bki-dot" style="background:' . esc_attr(Sources::colour((string) $value)) . '"></span>' . esc_html(Sources::botGroup((string) $value)) . '</td>',
            'status' => '<td><span class="bki-pill" style="--c:' . esc_attr(Sources::STATUSES[(string) $value][1] ?? '#94a3b8') . '" title="' . esc_attr(Sources::STATUSES[(string) $value][2] ?? '') . '">' . esc_html(Sources::status((string) $value)) . '</span></td>',
            'path' => '<td class="bki-path">' . ($value === '' ? '<span class="bki-muted">—</span>' : self::pathLink((string) $value)) . '</td>',
            'device' => '<td>' . esc_html(Sources::device((string) $value)) . '</td>',
            'date' => '<td data-sort="' . esc_attr((string) $value) . '">' . esc_html($value ? wp_date(strlen((string) $value) > 10 ? 'j M Y, H:i' : 'j M Y', strtotime((string) $value)) : '—') . '</td>',
            'link' => '<td><a href="' . esc_url((string) ($row['edit'] ?? '')) . '">' . esc_html((string) $value) . '</a></td>',
            default => '<td>' . esc_html((string) ($value === '' ? '—' : $value)) . '</td>',
        };
    }

    public static function sourceBadge(string $source, string $group): string
    {
        if ($source === 'unknown') { return '<span class="bki-muted">Невідомо</span>'; }
        return '<span class="bki-source"><span class="bki-dot" style="background:' . esc_attr(Sources::colour($group)) . '"></span><b>' . esc_html(Sources::source($source)) . '</b></span>';
    }

    public static function groupBadge(string $group): string
    {
        if ($group === 'unknown') { return '<span class="bki-muted">Без джерела</span>'; }
        return '<span class="bki-pill" style="--c:' . esc_attr(Sources::colour($group)) . '">' . esc_html(Sources::group($group)) . '</span>';
    }

    /** Storefront link for a path, with the product or page name when known. */
    public static function pathLink(string $path): string
    {
        $storefront = untrailingslashit((string) (get_option('babykangaroo_settings')['frontend_url'] ?? ''));
        $label = self::pageLabel($path);
        $text = esc_html($label) . ($label !== $path ? ' <small>' . esc_html($path) . '</small>' : '');
        return $storefront ? '<a href="' . esc_url($storefront . $path) . '" target="_blank" rel="noopener">' . $text . '</a>' : $text;
    }

    public static function pageLabel(string $path): string
    {
        static $cache = [];
        if (isset($cache[$path])) { return $cache[$path]; }
        $label = $path;
        if ($path === '/') {
            $label = 'Головна';
        } elseif (preg_match('#^/product/([^/?]+)#', $path, $match)) {
            $product = get_page_by_path(sanitize_title(rawurldecode($match[1])), OBJECT, 'product');
            $label = $product ? get_the_title($product) : $path;
        } elseif (preg_match('#^/catalog/([^/?]+)#', $path, $match)) {
            $term = get_term_by('slug', sanitize_title(rawurldecode($match[1])), 'product_cat');
            $label = $term ? 'Каталог · ' . $term->name : $path;
        } elseif ($path === '/catalog') {
            $label = 'Каталог';
        }
        return $cache[$path] = $label;
    }

    /** @param array{name: string, columns: array<string, array{label: string, type?: string}>, rows: list<array<string, mixed>>} $report */
    public static function csv(array $report, Filters $filters): never
    {
        nocache_headers();
        header('Content-Type: text/csv; charset=utf-8');
        header('Content-Disposition: attachment; filename="babykangaroo-' . sanitize_file_name($report['name']) . '-' . $filters->from . '_' . $filters->to . '.csv"');
        $out = fopen('php://output', 'w');
        fwrite($out, "\xEF\xBB\xBF");
        fputcsv($out, array_column($report['columns'], 'label'), ';');
        foreach ($report['rows'] as $row) {
            $line = [];
            foreach ($report['columns'] as $key => $column) {
                $value = $row[$key] ?? '';
                $line[] = match ($column['type'] ?? 'text') {
                    'source' => $value === 'unknown' ? 'Невідомо' : Sources::source((string) $value),
                    'group' => $value === 'unknown' ? 'Без джерела' : Sources::group((string) $value),
                    'botgroup' => Sources::botGroup((string) $value),
                    'status' => Sources::status((string) $value),
                    'device' => Sources::device((string) $value),
                    'money', 'pct', 'share' => number_format((float) $value, 2, ',', ''),
                    'path' => (string) $value,
                    default => is_bool($value) ? ($value ? 'так' : 'ні') : (string) $value,
                };
            }
            fputcsv($out, $line, ';');
        }
        fclose($out);
        exit;
    }

    public static function share(float|int $part, float|int $whole): float
    {
        return $whole > 0 ? round($part / $whole * 100, 1) : 0.0;
    }

    private static function script(): void
    {
        echo "<script>document.querySelectorAll('[data-bki-sort] th').forEach(function(th,i){function sort(){var table=th.closest('table'),body=table.tBodies[0],rows=Array.from(body.rows),num=th.dataset.type==='num',dir=th.dataset.dir==='asc'?'desc':'asc';table.querySelectorAll('th').forEach(function(x){delete x.dataset.dir;});th.dataset.dir=dir;rows.sort(function(a,b){var x=a.cells[i],y=b.cells[i];var p=x.dataset.sort??x.textContent.trim(),q=y.dataset.sort??y.textContent.trim();if(num){p=parseFloat(p)||0;q=parseFloat(q)||0;}var r=num?p-q:String(p).localeCompare(String(q),'uk');return dir==='asc'?r:-r;});rows.forEach(function(r){body.appendChild(r);});}th.addEventListener('click',sort);th.addEventListener('keydown',function(e){if(e.key==='Enter'||e.key===' '){e.preventDefault();sort();}});});</script>";
    }

    public static function styles(): void
    {
        echo '<style>
.bk-insights{--bki-navy:#17405e;--bki-ice:#e0f2fe;--bki-red:#dc2626;--bki-line:#e5e7eb;--bki-muted:#64748b;--bki-bg:#f8fafc;max-width:1360px}
.bki-head{margin:14px 0 14px}.bki-kicker{font-size:11px;letter-spacing:.12em;text-transform:uppercase;color:var(--bki-red);font-weight:600}
.bki-head h1{font-size:28px;font-weight:700;color:var(--bki-navy);padding:0;margin:2px 0 4px}.bki-head p{margin:0;color:var(--bki-muted);max-width:820px}
.bki-nav{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 16px;padding:6px;background:#fff;border:1px solid var(--bki-line);border-radius:14px}
.bki-nav a{padding:8px 14px;border-radius:10px;text-decoration:none;color:var(--bki-navy);font-weight:500}.bki-nav a:hover{background:var(--bki-bg)}.bki-nav a.is-active{background:var(--bki-navy);color:#fff}
.bki-filters{background:#fff;border:1px solid var(--bki-line);border-radius:14px;padding:14px 16px;margin-bottom:16px}
.bki-presets{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:12px}.bki-presets a{padding:5px 12px;border-radius:999px;border:1px solid var(--bki-line);text-decoration:none;color:var(--bki-navy);font-size:12px}
.bki-presets a.is-active{background:var(--bki-navy);border-color:var(--bki-navy);color:#fff}
.bki-filter-row{display:flex;flex-wrap:wrap;gap:10px;align-items:flex-end}.bki-filter-row label{display:flex;flex-direction:column;gap:4px;min-width:130px}
.bki-filter-row label span{font-size:11px;color:var(--bki-muted);text-transform:uppercase;letter-spacing:.06em}.bki-filter-row input,.bki-filter-row select{border-radius:8px;border-color:#cbd5e1;min-height:32px}
.bki-filter-actions{display:flex;gap:6px;margin-left:auto}.bki-export .dashicons{font-size:16px;width:16px;height:16px;vertical-align:-3px}.bki-range{margin:10px 0 0;color:var(--bki-muted);font-size:12px}
.bki-cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px;margin-bottom:16px}
.bki-card{position:relative;background:#fff;border:1px solid var(--bki-line);border-radius:14px;padding:16px 18px;display:flex;flex-direction:column;gap:4px;box-shadow:0 1px 2px #0000000a}
.bki-card .dashicons{color:var(--bki-navy);background:var(--bki-ice);border-radius:10px;padding:7px;width:20px;height:20px;font-size:20px;margin-bottom:6px}
.bki-card--ai .dashicons{color:#7c3aed;background:#ede9fe}.bki-card--warn .dashicons{color:var(--bki-red);background:#fee2e2}.bki-card--ok .dashicons{color:#15803d;background:#dcfce7}
.bki-card b{font-size:26px;color:var(--bki-navy);line-height:1.1}.bki-card small{color:var(--bki-muted)}
.bki-delta{position:absolute;top:16px;right:16px;font-style:normal;font-size:12px;font-weight:600;border-radius:999px;padding:2px 8px}
.bki-delta--up{background:#dcfce7;color:#15803d}.bki-delta--down{background:#fee2e2;color:#b91c1c}.bki-delta--flat{background:var(--bki-bg);color:var(--bki-muted)}
.bki-panel{background:#fff;border:1px solid var(--bki-line);border-radius:14px;padding:18px 20px;margin-bottom:16px;box-shadow:0 1px 2px #0000000a}
.bki-panel__head{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}.bki-panel h2{font-size:16px;margin:0;color:var(--bki-navy)}
.bki-count{color:var(--bki-muted);font-size:12px}.bki-hint{color:var(--bki-muted);margin:6px 0 12px}.bki-empty{color:var(--bki-muted);margin:12px 0 0}.bki-muted{color:var(--bki-muted)}
.bki-grid{display:grid;grid-template-columns:2fr 1fr;gap:16px;margin-bottom:16px}.bki-grid--even{grid-template-columns:1fr 1fr}.bki-grid--three{grid-template-columns:repeat(3,1fr)}.bki-grid .bki-panel{margin:0}.bki-stack{display:flex;flex-direction:column;gap:16px}
.bki-chart{width:100%;height:200px;margin-top:12px}.bki-chart .bki-hit{fill:transparent}.bki-chart .bki-hit:hover{fill:#0f172a0d}
.bki-legend{color:var(--bki-muted);display:flex;align-items:center;gap:6px;flex-wrap:wrap;font-size:12px}.bki-legend i{display:inline-block;width:10px;height:10px;border-radius:3px;margin-left:8px}
.bki-axis{display:flex;justify-content:space-between;color:var(--bki-muted);font-size:12px}
.bki-scroll{overflow-x:auto}.bki-table{width:100%;border-collapse:collapse}.bki-table th{text-align:left;font-weight:500;color:var(--bki-muted);font-size:12px;border-bottom:1px solid var(--bki-line);padding:8px 8px;white-space:nowrap;cursor:pointer;user-select:none;position:sticky;top:32px;background:#fff}
.bki-table th[data-dir=asc]:after{content:" ▲";font-size:9px}.bki-table th[data-dir=desc]:after{content:" ▼";font-size:9px}
.bki-table td{padding:8px;border-bottom:1px solid #f1f5f9;vertical-align:middle}.bki-table tbody tr:hover td{background:var(--bki-bg)}.bki-table .num{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}
.bki-table tfoot td{font-weight:600;color:var(--bki-navy);border-top:2px solid var(--bki-line);border-bottom:0}
.bki-path a{text-decoration:none;color:var(--bki-navy);font-weight:500}.bki-path small{display:block;color:var(--bki-muted);font-weight:400}
.bki-dot{display:inline-block;width:9px;height:9px;border-radius:50%;margin-right:7px;vertical-align:0}.bki-source b{color:var(--bki-navy);font-weight:600}
.bki-pill{display:inline-block;border-radius:999px;padding:2px 10px;font-size:12px;font-weight:500;color:var(--c);background:color-mix(in srgb,var(--c) 12%,#fff);white-space:nowrap}
.bki-bar{display:inline-block;width:70px;height:6px;border-radius:999px;background:#f1f5f9;margin-right:8px;vertical-align:middle;overflow:hidden}.bki-bar i{display:block;height:100%;background:var(--bki-navy);border-radius:999px}
.bki-groups{display:flex;flex-direction:column;gap:10px;margin-top:12px}.bki-groups div{display:grid;grid-template-columns:150px 1fr 70px;align-items:center;gap:10px}.bki-groups .bki-bar{width:100%;height:10px;margin:0}.bki-groups em{font-style:normal;text-align:right;color:var(--bki-muted)}
.bki-product{display:flex;align-items:center;gap:10px}.bki-product img,.bki-thumb{width:36px;height:36px;border-radius:8px;object-fit:contain;background:var(--bki-bg);flex:none}.bki-product a{text-decoration:none;color:var(--bki-navy);font-weight:500}
.bki-queries{margin:10px 0 0;padding:0;list-style:none;display:flex;flex-direction:column;gap:6px}.bki-queries li{display:flex;justify-content:space-between;gap:12px;padding:8px 12px;border-radius:10px;background:var(--bki-bg)}
.bki-queries li.is-missing{background:#fef2f2}.bki-queries small{color:var(--bki-muted);white-space:nowrap}
.bki-form,.bki-danger{max-width:820px}.bki-field{display:flex;flex-direction:column;gap:6px;margin:18px 0}.bki-field small{color:var(--bki-muted)}
.bki-field textarea,.bki-field select,.bki-field input{max-width:100%;border-radius:10px;border-color:#cbd5e1;padding:8px 12px}.bki-field textarea{font-family:ui-monospace,monospace}
.bki-inline{display:flex;gap:16px;flex-wrap:wrap}.bki-inline .bki-field{flex:1;min-width:200px}
.bki-switch{display:flex;align-items:center;gap:12px;margin:16px 0;font-weight:500;cursor:pointer}.bki-switch input{position:absolute;opacity:0}
.bki-switch span{width:44px;height:24px;border-radius:999px;background:#cbd5e1;position:relative;transition:.2s;flex:none}.bki-switch span:after{content:"";position:absolute;top:3px;left:3px;width:18px;height:18px;border-radius:50%;background:#fff;transition:.2s}
.bki-switch input:checked+span{background:var(--bki-navy)}.bki-switch input:checked+span:after{left:23px}.bki-switch input:focus-visible+span{outline:2px solid var(--bki-red);outline-offset:2px}
.bki-myip{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.bki-badge{background:var(--bki-ice);color:var(--bki-navy);border-radius:999px;padding:2px 10px;font-size:12px}
.bki-danger{border-color:#fecaca}.bki-danger h2{color:var(--bki-red)}.bki-button-danger{color:#fff!important;background:var(--bki-red)!important;border-color:var(--bki-red)!important}
.bki-note{border-radius:12px;padding:12px 16px;margin-bottom:16px;background:var(--bki-ice);color:var(--bki-navy)}.bki-note--warn{background:#fef3c7;color:#78350f}.bki-note--ok{background:#dcfce7;color:#14532d}
.bki-live{display:grid;grid-template-columns:auto 1fr;gap:12px 28px;align-items:center}.bki-live__count{display:flex;align-items:center;gap:10px}
.bki-live__count b{font-size:40px;line-height:1;color:var(--bki-navy)}.bki-live__count small{color:var(--bki-muted);max-width:70px}
.bki-live__dot{width:12px;height:12px;border-radius:50%;background:#16a34a;box-shadow:0 0 0 0 #16a34a80;animation:bki-pulse 2s infinite}
@keyframes bki-pulse{70%{box-shadow:0 0 0 10px #16a34a00}100%{box-shadow:0 0 0 0 #16a34a00}}@media(prefers-reduced-motion:reduce){.bki-live__dot{animation:none}}
.bki-live__pages{margin:0;padding:0;list-style:none;display:flex;flex-wrap:wrap;gap:8px}.bki-live__pages li{display:flex;align-items:center;gap:8px;background:var(--bki-bg);border-radius:999px;padding:6px 8px 6px 14px}
.bki-live__pages a{color:var(--bki-navy);text-decoration:none;font-weight:500}.bki-live__pages li b{background:var(--bki-navy);color:#fff;border-radius:999px;min-width:22px;text-align:center;padding:1px 6px;font-size:12px}
.bki-live__pages li.is-empty{color:var(--bki-muted);padding-right:14px}.bki-live__note{grid-column:1/-1;color:var(--bki-muted)}
.bki-more{display:inline-block;margin-top:12px;text-decoration:none;font-weight:500}.bki-foot{color:var(--bki-muted);font-size:12px;margin-top:8px}
.bki-link-out{display:flex;gap:8px;align-items:center}.bki-link-out input{flex:1;font-family:ui-monospace,monospace;border-radius:10px;padding:8px 12px}
.bki-legend-list{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:10px;margin:12px 0 0;padding:0;list-style:none}.bki-legend-list li{background:var(--bki-bg);border-radius:10px;padding:10px 12px}.bki-legend-list small{display:block;color:var(--bki-muted)}
@media(max-width:1100px){.bki-grid,.bki-grid--even,.bki-grid--three{grid-template-columns:1fr}.bki-filter-actions{margin-left:0}}
</style>';
    }
}
