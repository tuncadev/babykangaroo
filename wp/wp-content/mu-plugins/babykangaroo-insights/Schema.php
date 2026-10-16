<?php
declare(strict_types=1);
namespace BabyKangaroo\Insights;

defined('ABSPATH') || exit;

/** Daily counters per product and per search query, plus open tabs for «live». No visitor data is stored. */
final class Schema
{
    private const VERSION = '3';
    private const OPTION = 'bk_insights_db_version';

    public static function products(): string
    {
        global $wpdb;
        return $wpdb->prefix . 'bk_product_stats';
    }

    public static function searches(): string
    {
        global $wpdb;
        return $wpdb->prefix . 'bk_search_stats';
    }

    public static function live(): string
    {
        global $wpdb;
        return $wpdb->prefix . 'bk_live_visitors';
    }

    public static function bots(): string
    {
        global $wpdb;
        return $wpdb->prefix . 'bk_bot_stats';
    }

    public static function install(): void
    {
        if (get_option(self::OPTION) === self::VERSION) {
            return;
        }
        global $wpdb;
        require_once ABSPATH . 'wp-admin/includes/upgrade.php';
        $charset = $wpdb->get_charset_collate();
        dbDelta('CREATE TABLE ' . self::products() . " (
  day date NOT NULL,
  product_id bigint(20) unsigned NOT NULL,
  views int(10) unsigned NOT NULL DEFAULT 0,
  direct int(10) unsigned NOT NULL DEFAULT 0,
  search int(10) unsigned NOT NULL DEFAULT 0,
  cart int(10) unsigned NOT NULL DEFAULT 0,
  checkout int(10) unsigned NOT NULL DEFAULT 0,
  paid int(10) unsigned NOT NULL DEFAULT 0,
  PRIMARY KEY  (day,product_id),
  KEY product_id (product_id)
) $charset;");
        dbDelta('CREATE TABLE ' . self::searches() . " (
  day date NOT NULL,
  query varchar(80) NOT NULL,
  searches int(10) unsigned NOT NULL DEFAULT 0,
  clicks int(10) unsigned NOT NULL DEFAULT 0,
  results int(10) unsigned NOT NULL DEFAULT 0,
  PRIMARY KEY  (day,query)
) $charset;");
        // One row per open browser tab (random tab ID, no visitor data), removed after a few minutes.
        dbDelta('CREATE TABLE ' . self::live() . " (
  tab char(24) NOT NULL,
  path varchar(200) NOT NULL DEFAULT '',
  seen datetime NOT NULL,
  PRIMARY KEY  (tab),
  KEY seen (seen)
) $charset;");
        // Daily visits of known crawlers and AI agents per page (bot name from its user agent; nothing about people).
        dbDelta('CREATE TABLE ' . self::bots() . " (
  day date NOT NULL,
  bot varchar(40) NOT NULL,
  bot_group varchar(20) NOT NULL DEFAULT '',
  path varchar(191) NOT NULL,
  hits int(10) unsigned NOT NULL DEFAULT 0,
  PRIMARY KEY  (day,bot,path),
  KEY bot (bot)
) $charset;");
        update_option(self::OPTION, self::VERSION, true);
    }
}
