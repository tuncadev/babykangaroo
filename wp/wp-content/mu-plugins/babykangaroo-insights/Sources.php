<?php
declare(strict_types=1);
namespace BabyKangaroo\Insights;

defined('ABSPATH') || exit;

/** Labels and colours for traffic source groups, sources, bot groups and verification states (storefront keys). */
final class Sources
{
    /** group => [label, colour] in report order */
    public const GROUPS = [
        'ai' => ['AI-асистенти', '#7c3aed'], 'search' => ['Пошукові системи', '#2563eb'], 'social' => ['Соцмережі', '#db2777'],
        'messenger' => ['Месенджери', '#0891b2'], 'shopping' => ['Маркетплейси та Google (автомітки)', '#ea580c'], 'ads' => ['Реклама', '#ca8a04'],
        'email' => ['Пошта', '#65a30d'], 'campaign' => ['Кампанії (UTM)', '#9333ea'], 'referral' => ['Інші сайти', '#64748b'],
        'direct' => ['Прямі заходи', '#17405e'],
    ];

    public const SOURCES = [
        'chatgpt' => 'ChatGPT', 'perplexity' => 'Perplexity', 'gemini' => 'Gemini', 'copilot' => 'Copilot', 'claude' => 'Claude',
        'deepseek' => 'DeepSeek', 'grok' => 'Grok', 'meta-ai' => 'Meta AI', 'mistral' => 'Le Chat (Mistral)', 'ai-other' => 'Інші AI',
        'google' => 'Google', 'bing' => 'Bing', 'duckduckgo' => 'DuckDuckGo', 'yahoo' => 'Yahoo', 'ecosia' => 'Ecosia', 'brave' => 'Brave Search',
        'yandex' => 'Yandex', 'baidu' => 'Baidu', 'meta-ua' => 'META.ua', 'instagram' => 'Instagram', 'facebook' => 'Facebook',
        'threads' => 'Threads', 'tiktok' => 'TikTok', 'youtube' => 'YouTube', 'pinterest' => 'Pinterest', 'x' => 'X (Twitter)',
        'linkedin' => 'LinkedIn', 'reddit' => 'Reddit', 'telegram' => 'Telegram', 'viber' => 'Viber', 'whatsapp' => 'WhatsApp',
        'hotline' => 'Hotline', 'prom' => 'Prom', 'rozetka' => 'Rozetka', 'olx' => 'OLX', 'google-shopping' => 'Google (автомітки; місце показу невідоме)',
        'google-ads' => 'Google Ads', 'email' => 'E-mail', 'direct' => 'Прямий захід',
    ];

    public const BOT_GROUPS = [
        'ai-search' => ['AI-пошук і запити користувачів', '#7c3aed'], 'ai-training' => ['AI-навчання', '#a855f7'],
        'search' => ['Пошукові роботи', '#2563eb'], 'preview' => ['Попередній перегляд посилань', '#0891b2'],
        'seo' => ['SEO-сервіси', '#ea580c'], 'other' => ['Інші боти та скрипти', '#64748b'],
    ];

    public const STATUSES = [
        'verified' => ['Підтверджений', '#16a34a', 'IP або DNS належить власнику бота'],
        'claimed' => ['Не підтверджено', '#ca8a04', 'Назву взято з User-Agent; особу бота не підтверджено. Спосіб перевірки відсутній або перевірка тимчасово недоступна. Це не означає, що запит безпечний.'],
        'spoofed' => ['Підробка', '#dc2626', 'Видає себе за бота, перевірку не пройшов'],
    ];

    public const PROBES = [
        'env' => 'Файли .env', 'vcs' => 'Репозиторії (.git)', 'dotfile' => 'Службові файли', 'wordpress' => 'WordPress-адреси',
        'admin-tools' => 'Адмін-інструменти', 'php' => 'PHP/скрипти', 'backup' => 'Архіви та дампи', 'config' => 'Конфіги та ключі',
        'packages' => 'Пакети й секрети',
    ];

    public const DEVICES = ['mobile' => 'Мобільний', 'tablet' => 'Планшет', 'desktop' => 'Компʼютер'];

    public static function group(string $key): string { return self::GROUPS[$key][0] ?? $key; }
    public static function colour(string $key): string { return self::GROUPS[$key][1] ?? self::BOT_GROUPS[$key][1] ?? '#94a3b8'; }
    public static function source(string $key): string { return self::SOURCES[$key] ?? $key; }

    /** Preserve the existing native Woo order metadata contract; Insights reports use neutral display labels instead.
     * Native historical labels are not evidence of the specific Google surface and are not rewritten.
     */
    public static function nativeOrderSourceLabel(string $key): string { return $key === 'google-shopping' ? 'Google Покупки' : self::source($key); }
    public static function nativeOrderGroupLabel(string $key): string { return $key === 'shopping' ? 'Маркетплейси' : self::group($key); }
    public static function botGroup(string $key): string { return self::BOT_GROUPS[$key][0] ?? $key; }
    public static function status(string $key): string { return self::STATUSES[$key][0] ?? $key; }
    public static function probe(string $key): string { return self::PROBES[$key] ?? $key; }
    public static function device(string $key): string { return self::DEVICES[$key] ?? $key; }

    /** Normalised storefront value: lower-case slug, at most $max characters. */
    public static function slug(mixed $value, int $max): string
    {
        $value = mb_strtolower(trim(is_string($value) ? $value : ''));
        $value = preg_replace('/[^a-z0-9а-яіїєґ ._-]+/u', '-', $value) ?? '';
        return mb_substr(trim(preg_replace('/-+/', '-', $value) ?? '', '-'), 0, $max);
    }

    public static function path(mixed $value): string
    {
        $path = is_string($value) ? sanitize_text_field(rawurldecode($value)) : '';
        return '/' . ltrim(mb_substr($path, 0, 190), '/');
    }
}
