<?php
/** @var array $groups @var string $action @var bool $saved */
if (!defined('ABSPATH')) { exit; }
?>
<div class="wrap">
    <h1>Меню каталогу</h1>
    <p>Меню вітрини будується з категорій товарів. Перетягніть пункти, щоб змінити їхній порядок, і збережіть. Зміни з’являються на вітрині протягом хвилини. Назви й вкладеність редагуються в Товари → Категорії.</p>
    <?php if ($saved): ?><div class="notice notice-success is-dismissible"><p>Порядок меню збережено.</p></div><?php endif; ?>
    <form action="<?php echo esc_url(admin_url('admin-post.php')); ?>" method="post">
        <input type="hidden" name="action" value="<?php echo esc_attr($action); ?>">
        <?php wp_nonce_field($action); ?>
        <?php foreach ($groups as $parent => $group): ?>
            <h2><?php echo esc_html($group['title']); ?></h2>
            <ul class="bk-menu-order" style="max-width:520px;margin:0 0 24px">
                <?php foreach ($group['terms'] as $term): ?>
                    <li style="display:flex;align-items:center;gap:10px;background:#fff;border:1px solid #c3c4c7;margin:0 0 -1px;padding:10px 12px;cursor:move">
                        <span class="dashicons dashicons-menu" aria-hidden="true"></span>
                        <input type="hidden" name="order[<?php echo (int) $parent; ?>][]" value="<?php echo (int) $term['id']; ?>">
                        <strong><?php echo esc_html($term['name']); ?></strong>
                        <span style="margin-left:auto;color:#646970"><?php echo (int) $term['count']; ?> тов.</span>
                    </li>
                <?php endforeach; ?>
            </ul>
        <?php endforeach; ?>
        <?php submit_button('Зберегти порядок'); ?>
    </form>
</div>
<script>jQuery(function ($) { $('.bk-menu-order').sortable({ axis: 'y', containment: 'parent', tolerance: 'pointer' }); });</script>
