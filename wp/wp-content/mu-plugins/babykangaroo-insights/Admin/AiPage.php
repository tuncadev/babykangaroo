<?php
declare(strict_types=1);
namespace BabyKangaroo\Insights\Admin;

use BabyKangaroo\Insights\Filters;
use BabyKangaroo\Insights\Sources;

defined('ABSPATH') || exit;

/** Search engines, AI crawlers and link previews: who reads which pages, verified against the owners' IP ranges or DNS. */
final class AiPage implements Page
{
    private const COMPANIES = [
        'OAI-SearchBot' => 'OpenAI', 'ChatGPT-User' => 'OpenAI', 'GPTBot' => 'OpenAI', 'Perplexity-User' => 'Perplexity', 'PerplexityBot' => 'Perplexity',
        'Claude-SearchBot' => 'Anthropic', 'Claude-User' => 'Anthropic', 'ClaudeBot' => 'Anthropic', 'DuckAssistBot' => 'DuckDuckGo', 'MistralAI-User' => 'Mistral',
        'Google AI' => 'Google', 'meta-externalagent' => 'Meta', 'CCBot' => 'Common Crawl', 'Bytespider' => 'ByteDance', 'Amazonbot' => 'Amazon', 'cohere-ai' => 'Cohere',
        'Google Merchant' => 'Google', 'Googlebot' => 'Google', 'Bingbot' => 'Microsoft', 'Applebot' => 'Apple', 'DuckDuckBot' => 'DuckDuckGo', 'YandexBot' => 'Yandex',
        'Baiduspider' => 'Baidu', 'facebookexternalhit' => 'Meta', 'TelegramBot' => 'Telegram', 'Viber' => 'Rakuten Viber', 'WhatsApp' => 'Meta', 'Twitterbot' => 'X',
        'Slackbot' => 'Slack', 'LinkedInBot' => 'LinkedIn', 'Discordbot' => 'Discord', 'AhrefsBot' => 'Ahrefs', 'SemrushBot' => 'Semrush', 'MJ12bot' => 'Majestic',
        'DotBot' => 'Moz', 'DataForSeoBot' => 'DataForSEO',
    ];

    public function __construct(private readonly Services $s) {}

    public function slug(): string { return 'bk-insights-ai'; }
    public function title(): string { return 'AI та боти'; }

    public function render(Filters $filters): void
    {
        Ui::open($this->slug(), 'AI та боти', 'Назви ботів і компаній визначено за User-Agent — цей заголовок можна підробити. Лише статус «Підтверджений» означає успішну перевірку IP або DNS. «Не підтверджено» не означає довіру до запиту. Розпізнані спроби доступу до секретів та експлойтів потрапляють у «Безпеку», незалежно від назви бота; старі записи можуть містити такі запити.');
        $bots = [];
        foreach ($this->s->traffic->values('bot', $filters, 'source') as $bot) { $bots[$bot] = $bot; }
        Ui::filters($this->slug(), $filters, ['by' => ['bots' => 'Боти', 'pages' => 'Сторінки'], 'botgroup' => array_map(static fn (array $g): string => $g[0], Sources::BOT_GROUPS), 'status' => array_map(static fn (array $s): string => $s[0], Sources::STATUSES), 'source' => $bots, 'landing' => 'text']);
        $groups = $this->s->traffic->split('bot', $filters, 'grp');
        $statuses = $this->s->traffic->split('bot', $filters, 'status');
        $humans = $this->s->traffic->split('human', $filters, 'grp');
        $ai = $this->s->traffic->totals('bot', $filters, " AND grp IN ('ai-search', 'ai-training') AND status <> 'spoofed'");
        $aiSearch = $this->s->traffic->totals('bot', $filters, " AND grp = 'ai-search' AND status <> 'spoofed'");
        Ui::cards([
            ['label' => 'AI-пошук і запити користувачів', 'value' => $aiSearch['hits'], 'icon' => 'superhero', 'tone' => 'ai', 'hint' => 'OAI-SearchBot, ChatGPT-User, PerplexityBot, Claude-SearchBot… — сторінки, які AI читає, щоб відповісти людям'],
            ['label' => 'Усі запити AI-ботів', 'value' => $ai['hits'], 'icon' => 'admin-site-alt3', 'tone' => 'ai'],
            ['label' => 'Люди, що прийшли з AI', 'value' => $humans['ai'] ?? 0, 'icon' => 'groups', 'tone' => 'ok'],
            ['label' => 'Пошукові роботи', 'value' => $groups['search'] ?? 0, 'icon' => 'search'],
            ['label' => 'Підтверджені', 'value' => $statuses['verified'] ?? 0, 'icon' => 'yes-alt', 'tone' => 'ok'],
            ['label' => 'Підробки', 'value' => $statuses['spoofed'] ?? 0, 'icon' => 'warning', 'tone' => 'warn', 'hint' => 'Запити з заголовком відомого бота, що не пройшли перевірку IP/DNS'],
        ]);
        Ui::chart('Запити ботів за днями', $this->s->traffic->daily('bot', $filters, 'status'), array_map(static fn (array $s): array => [$s[0], $s[1]], Sources::STATUSES));
        $report = $this->report($filters);
        Ui::table($filters->get('by') === 'pages' ? 'Сторінки, які читають боти' : 'Боти', $report['columns'], $report['rows'], $filters->get('by') === 'pages' ? 'Без підробок. «AI» — AI-пошук і AI-навчання разом.' : 'Окремий рядок для кожного бота, статусу перевірки та шляху. «Запити» — кількість звернень до цього шляху за вибраний період.');
        echo '<section class="bki-panel"><div class="bki-panel__head"><h2>Статуси перевірки</h2></div><ul class="bki-legend-list">';
        foreach (Sources::STATUSES as $key => [$label, $colour, $note]) { echo '<li><span class="bki-pill" style="--c:' . esc_attr($colour) . '">' . esc_html($label) . '</span><small>' . esc_html($note) . '</small></li>'; }
        echo '<li><b>Як перевіряємо</b><small>Google, Bing, OpenAI, Perplexity, Apple, Common Crawl — офіційні списки IP; Google, Bing, Apple, Amazon, Yandex — зворотний і прямий DNS. Anthropic, Meta, Telegram та інші не публікують способу перевірки.</small></li></ul></section>';
        Ui::close();
    }

    public function report(Filters $filters): ?array
    {
        if ($filters->get('by') === 'pages') {
            return ['name' => 'bot-pages', 'rows' => $this->s->traffic->botPages($filters), 'columns' => [
                'path' => ['label' => 'Сторінка', 'type' => 'path'], 'total' => ['label' => 'Усього', 'type' => 'int', 'total' => true],
                'ai' => ['label' => 'AI', 'type' => 'int', 'total' => true], 'search' => ['label' => 'Пошукові', 'type' => 'int', 'total' => true],
                'other' => ['label' => 'Інші', 'type' => 'int', 'total' => true], 'bots' => ['label' => 'Ботів', 'type' => 'int'],
            ]];
        }
        $rows = array_map(static fn (array $row): array => $row + ['company' => self::COMPANIES[$row['bot']] ?? '—'], $this->s->traffic->bots($filters, true));
        return ['name' => 'bots', 'rows' => $rows, 'columns' => [
            'bot' => ['label' => 'Заявлений бот'], 'company' => ['label' => 'Заявлена компанія'], 'group' => ['label' => 'Тип', 'type' => 'botgroup'],
            'status' => ['label' => 'Перевірка', 'type' => 'status'], 'path' => ['label' => 'Шлях / URL', 'type' => 'path'],
            'hits' => ['label' => 'Запити', 'type' => 'int', 'total' => true],
            'first' => ['label' => 'Перший візит', 'type' => 'date'], 'last' => ['label' => 'Останній візит', 'type' => 'date'],
        ]];
    }
}
