<?php
/** @var array $fields @var array $copy @var array $selections @var array $products @var string $previewUrl */
if (!defined('ABSPATH')) { exit; }
?>
<div class="wrap bk-home-editor">
    <h1>Головна сторінка BabyKangaroo</h1>
    <p>Тексти, банери й добірки для Next.js. Збережені зміни з’являються на вітрині протягом хвилини.</p>
    <p><a class="button" href="<?php echo esc_url($previewUrl); ?>" target="_blank" rel="noopener noreferrer">Переглянути з чернетками (1 година)</a></p>
    <?php settings_errors(); ?>
    <form action="options.php" method="post">
        <?php settings_fields('babykangaroo_homepage'); ?>
        <h2>Добірки товарів</h2>
        <p>Порожня добірка використовує автоматичний вибір. У публічній версії чернетки приховані. Ctrl/Cmd дозволяє обирати кілька товарів.</p>
        <?php foreach (['collection' => 'Основна добірка', 'fan' => 'Віяло — до 4 товарів', 'editorial' => 'Редакційна добірка — до 2 товарів'] as $section => $title): ?>
            <p><label><strong><?php echo esc_html($title); ?></strong><br>
                <select name="babykangaroo_homepage[products][<?php echo esc_attr($section); ?>][]" multiple size="7" style="width:min(100%,750px)">
                    <?php foreach ($products as $product): ?>
                        <option value="<?php echo esc_attr((string) $product->get_id()); ?>" <?php selected(in_array($product->get_id(), $selections[$section] ?? [], true)); ?>><?php echo esc_html($product->get_name() . ($product->get_status() === 'draft' ? ' [чернетка]' : '')); ?></option>
                    <?php endforeach; ?>
                </select>
            </label></p>
        <?php endforeach; ?>
        <?php $group = null; foreach ($fields as $key => $field): ?>
            <?php if ($group !== $field['group']): ?>
                <?php if ($group !== null): ?></div></details><?php endif; ?>
                <?php $group = $field['group']; ?>
                <details style="background:white;border:1px solid #ddd;margin:12px 0;padding:16px"><summary style="cursor:pointer;font-size:16px;font-weight:600"><?php echo esc_html($group); ?></summary><div>
            <?php endif; ?>
            <p><label for="bk-<?php echo esc_attr($key); ?>"><strong><?php echo esc_html($field['label']); ?></strong></label><br>
            <?php if ($field['type'] === 'image'): ?>
                <input class="large-text bk-image-url" id="bk-<?php echo esc_attr($key); ?>" name="babykangaroo_homepage[copy][<?php echo esc_attr($key); ?>]" value="<?php echo esc_attr($copy[$key]); ?>">
                <button type="button" class="button bk-select-image">Обрати з медіатеки</button>
            <?php else: ?>
                <textarea class="large-text" rows="2" id="bk-<?php echo esc_attr($key); ?>" name="babykangaroo_homepage[copy][<?php echo esc_attr($key); ?>]"><?php echo esc_textarea($copy[$key]); ?></textarea>
            <?php endif; ?></p>
        <?php endforeach; if ($group !== null): ?></div></details><?php endif; ?>
        <?php submit_button('Зберегти головну сторінку'); ?>
    </form>
</div>
