<?php
/**
 * Plugin Name: BabyKangaroo Transliteration
 * Description: Slugs from Ukrainian titles follow the official Ukrainian transliteration (KMU resolution No. 55, 2010), e.g. «Ліжка-машинки» → lizhka-mashynky.
 *
 * Owner decision 2026-10-16. Runs before Cyr2Lat (which then sees Latin text only), so every new slug
 * (categories, products, pages) uses the same rules. Existing product slugs are not changed by this plugin.
 */
if (!defined('ABSPATH')) {
    exit;
}

/** Official Ukrainian transliteration; Є, Ї, Й, Ю, Я are written differently at the start of a word. */
function babykangaroo_transliterate(string $text): string
{
    if (!preg_match('/[\p{Cyrillic}№×]/u', $text)) {
        return $text;
    }
    static $letters = [
        'а' => 'a', 'б' => 'b', 'в' => 'v', 'г' => 'h', 'ґ' => 'g', 'д' => 'd', 'е' => 'e', 'є' => 'ie', 'ж' => 'zh',
        'з' => 'z', 'и' => 'y', 'і' => 'i', 'ї' => 'i', 'й' => 'i', 'к' => 'k', 'л' => 'l', 'м' => 'm', 'н' => 'n',
        'о' => 'o', 'п' => 'p', 'р' => 'r', 'с' => 's', 'т' => 't', 'у' => 'u', 'ф' => 'f', 'х' => 'kh', 'ц' => 'ts',
        'ч' => 'ch', 'ш' => 'sh', 'щ' => 'shch', 'ь' => '', 'ю' => 'iu', 'я' => 'ia', '’' => '', 'ʼ' => '', "'" => '',
        // Russian letters that may appear in supplier names.
        'ё' => 'io', 'ы' => 'y', 'э' => 'e', 'ъ' => '',
        // Signs from product names that would otherwise end up URL-encoded (BED-ROOM №5, 160×80).
        '№' => '', '×' => 'x',
    ];
    static $initial = ['є' => 'ye', 'ї' => 'yi', 'й' => 'y', 'ю' => 'yu', 'я' => 'ya'];
    $text = preg_replace('/зг/u', 'zgh', mb_strtolower($text));
    $result = '';
    $previous = '';
    foreach (preg_split('//u', $text, -1, PREG_SPLIT_NO_EMPTY) as $char) {
        $wordStart = $previous === '' || !preg_match('/[\p{L}’ʼ\']/u', $previous);
        $result .= $wordStart && isset($initial[$char]) ? $initial[$char] : ($letters[$char] ?? $char);
        $previous = $char;
    }
    return $result;
}

add_filter('sanitize_title', static function ($title, $raw = '', $context = 'display') {
    return is_string($title) ? babykangaroo_transliterate($title) : $title;
}, 5, 3);
