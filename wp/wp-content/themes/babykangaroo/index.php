<?php
/** Minimal WordPress fallback. The customer storefront is served by Next.js. */
if (!defined('ABSPATH')) {
    exit;
}
status_header(404);
nocache_headers();
?>
<!doctype html>
<html <?php language_attributes(); ?>>
<head>
    <meta charset="<?php bloginfo('charset'); ?>">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="robots" content="noindex, nofollow">
    <?php wp_head(); ?>
</head>
<body <?php body_class(); ?>>
<?php wp_body_open(); ?>
<main><h1><?php esc_html_e('Сторінку не знайдено.', 'babykangaroo'); ?></h1></main>
<?php wp_footer(); ?>
</body>
</html>
