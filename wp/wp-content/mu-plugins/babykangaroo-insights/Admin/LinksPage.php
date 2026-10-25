<?php
declare(strict_types=1);
namespace BabyKangaroo\Insights\Admin;

use BabyKangaroo\Insights\Filters;

defined('ABSPATH') || exit;

/** UTM link builder: tagged links for Instagram, Telegram, ads and mail, so each campaign shows up separately in the reports. */
final class LinksPage implements Page
{
    public function slug(): string { return 'bk-insights-links'; }
    public function title(): string { return 'UTM-посилання'; }

    public function render(Filters $filters): void
    {
        Ui::open($this->slug(), 'UTM-посилання', 'Позначені посилання для біо, сторіз, постів, розсилок і реклами. Кожна кампанія з’явиться окремим рядком у «Джерелах трафіку».');
        $storefront = untrailingslashit((string) (get_option('babykangaroo_settings')['frontend_url'] ?? home_url()));
        $sources = ['instagram' => 'Instagram', 'facebook' => 'Facebook', 'tiktok' => 'TikTok', 'telegram' => 'Telegram', 'viber' => 'Viber', 'youtube' => 'YouTube', 'google' => 'Google Ads', 'email' => 'E-mail', 'hotline' => 'Hotline', 'prom' => 'Prom'];
        $mediums = ['social' => 'Пост / профіль (social)', 'bio' => 'Посилання в біо (bio)', 'story' => 'Сторіз (story)', 'reels' => 'Reels (reels)', 'cpc' => 'Платна реклама (cpc)', 'email' => 'Розсилка (email)', 'referral' => 'Партнер (referral)'];
        echo '<section class="bki-panel bki-form" data-bk-utm data-base="' . esc_attr($storefront) . '"><div class="bki-panel__head"><h2>Конструктор</h2></div>';
        echo '<label class="bki-field"><b>Сторінка</b><input type="text" data-k="path" value="/" placeholder="/product/… або /catalog/…"><small>Шлях на вітрині: головна «/», каталог, категорія чи товар.</small></label>';
        echo '<div class="bki-inline"><label class="bki-field"><b>Джерело</b><select data-k="utm_source">';
        foreach ($sources as $value => $label) { echo '<option value="' . esc_attr($value) . '">' . esc_html($label) . '</option>'; }
        echo '</select></label><label class="bki-field"><b>Тип</b><select data-k="utm_medium">';
        foreach ($mediums as $value => $label) { echo '<option value="' . esc_attr($value) . '">' . esc_html($label) . '</option>'; }
        echo '</select></label></div><div class="bki-inline"><label class="bki-field"><b>Кампанія</b><input type="text" data-k="utm_campaign" placeholder="black-friday-2026"><small>Латиниця, цифри й дефіси.</small></label>'
            . '<label class="bki-field"><b>Пост / варіант</b><input type="text" data-k="utm_content" placeholder="story-2026-11-03-krovatka"><small>Окрема мітка для кожного поста, сторіс чи оголошення — так «Пости й оголошення» покажуть результат кожного.</small></label></div>';
        echo '<label class="bki-field"><b>Готове посилання</b><span class="bki-link-out"><input type="text" readonly data-out><button type="button" class="button button-primary" data-copy>Копіювати</button></span></label></section>';
        echo '<section class="bki-panel"><div class="bki-panel__head"><h2>Поради</h2></div><ul class="bki-legend-list">'
            . '<li><b>Instagram</b><small>Instagram часто приховує, звідки прийшов відвідувач. З міткою біо, сторіз і реклама рахуються точно.</small></li>'
            . '<li><b>Одна кампанія — одна назва</b><small>Пишіть назву однаково в усіх посиланнях кампанії, щоб звіт зібрав їх в один рядок.</small></li>'
            . '<li><b>Без міток</b><small>Google, Bing, ChatGPT, Perplexity, Facebook і месенджери визначаються автоматично; мітки потрібні для власних кампаній.</small></li></ul></section>';
        echo "<script>(function(){var box=document.querySelector('[data-bk-utm]');if(!box)return;var out=box.querySelector('[data-out]');function slug(v){return v.trim().toLowerCase().replace(/[^a-z0-9а-яіїєґ._-]+/gi,'-').replace(/-+/g,'-').replace(/^-|-$/g,'');}"
            . "function build(){var path=box.querySelector('[data-k=path]').value.trim()||'/';if(path.charAt(0)!=='/')path='/'+path;var u=new URL(box.dataset.base+path);['utm_source','utm_medium','utm_campaign','utm_content'].forEach(function(k){var v=slug(box.querySelector('[data-k='+k+']').value);if(v)u.searchParams.set(k,v);});out.value=u.toString();}"
            . "box.querySelectorAll('[data-k]').forEach(function(el){el.addEventListener('input',build);el.addEventListener('change',build);});box.querySelector('[data-copy]').addEventListener('click',function(){out.select();navigator.clipboard?navigator.clipboard.writeText(out.value):document.execCommand('copy');this.textContent='Скопійовано';var b=this;setTimeout(function(){b.textContent='Копіювати';},1500);});build();})();</script>";
        Ui::close();
    }

    public function report(Filters $filters): ?array { return null; }
}
