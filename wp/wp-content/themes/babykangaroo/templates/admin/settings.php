<?php
/** @var string $frontendUrl @var bool $graphqlAvailable */
if (!defined('ABSPATH')) {
    exit;
}
?>
<div class="wrap babykangaroo-settings" data-babykangaroo-settings>
    <h1>BabyKangaroo</h1>
    <p><?php esc_html_e('Налаштування WordPress для вітрини Next.js.', 'babykangaroo'); ?></p>
    <?php settings_errors(\BabyKangaroo\Classes\Settings::OPTION); ?>
    <form method="post" action="options.php">
        <?php settings_fields(\BabyKangaroo\Classes\Settings::GROUP); ?>
        <table class="form-table" role="presentation">
            <tr>
                <th scope="row"><label for="babykangaroo-frontend-url"><?php esc_html_e('Адреса вітрини', 'babykangaroo'); ?></label></th>
                <td>
                    <input id="babykangaroo-frontend-url" name="babykangaroo_settings[frontend_url]" type="url" class="regular-text" value="<?php echo esc_attr($frontendUrl); ?>" aria-describedby="babykangaroo-frontend-description">
                    <p id="babykangaroo-frontend-description" class="description"><?php esc_html_e('Публічна адреса Next.js. Залиште порожньою, доки її не визначено.', 'babykangaroo'); ?></p>
                </td>
            </tr>
        </table>
        <?php submit_button(); ?>
    </form>
    <section class="babykangaroo-settings__status" aria-labelledby="babykangaroo-graphql-heading">
        <h2 id="babykangaroo-graphql-heading">WPGraphQL</h2>
        <p><?php echo esc_html($graphqlAvailable ? __('Доступний. Запит babyKangarooSettings надає публічні налаштування.', 'babykangaroo') : __('Для GraphQL API потрібен активний плагін WPGraphQL.', 'babykangaroo')); ?></p>
    </section>
</div>
