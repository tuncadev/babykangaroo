<?php
declare(strict_types=1);
namespace BabyKangaroo\Insights;

defined('ABSPATH') || exit;

/** Daily counters per product, search query, traffic source, bot and probe, plus open tabs for «live». No visitor data is stored. */
final class Schema
{
    private const VERSION = '5';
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

    public static function traffic(): string
    {
        global $wpdb;
        return $wpdb->prefix . 'bk_traffic';
    }

    public static function probes(): string
    {
        global $wpdb;
        return $wpdb->prefix . 'bk_traffic_probes';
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
        // v5 (2026-10-25): dbDelta never changes a primary key (it tries to add a second one), so a v4 table gets the
        // content column and the new key here first; dbDelta below then finds the table already matching.
        $table = self::traffic();
        if ($wpdb->get_var($wpdb->prepare('SHOW TABLES LIKE %s', $table)) && !$wpdb->get_var($wpdb->prepare('SHOW COLUMNS FROM ' . $table . ' LIKE %s', 'content'))) {
            $wpdb->query('ALTER TABLE ' . $table . " ADD COLUMN content varchar(60) NOT NULL DEFAULT '' AFTER campaign, DROP PRIMARY KEY, ADD PRIMARY KEY (day,kind,source,status,campaign,content,path,device)");
        }
        // Daily traffic counters (no visitor data): kind human|bot; for humans the source group/source/campaign/content
        // (utm_content: the post, story or ad) of the visit, its landing page and device class; for bots the bot name,
        // its group and verification status.
        dbDelta('CREATE TABLE ' . self::traffic() . " (
  day date NOT NULL,
  kind varchar(8) NOT NULL,
  grp varchar(20) NOT NULL DEFAULT '',
  source varchar(40) NOT NULL,
  status varchar(10) NOT NULL DEFAULT '',
  campaign varchar(60) NOT NULL DEFAULT '',
  content varchar(60) NOT NULL DEFAULT '',
  path varchar(191) NOT NULL DEFAULT '/',
  device varchar(8) NOT NULL DEFAULT '',
  hits int(10) unsigned NOT NULL DEFAULT 0,
  carts int(10) unsigned NOT NULL DEFAULT 0,
  PRIMARY KEY  (day,kind,source,status,campaign,content,path,device),
  KEY kind_day (kind,day),
  KEY grp (grp)
) $charset;");
        // Requests hunting for secrets (.env, wp-config, .git…), answered 404 by the storefront; counts only.
        dbDelta('CREATE TABLE ' . self::probes() . " (
  day date NOT NULL,
  pattern varchar(20) NOT NULL,
  path varchar(191) NOT NULL,
  claimed varchar(40) NOT NULL DEFAULT '',
  hits int(10) unsigned NOT NULL DEFAULT 0,
  PRIMARY KEY  (day,pattern,path,claimed),
  KEY day (day)
) $charset;");
        // The user-agent-only bot table of 2026-10-16 is replaced by verified bot rows in bk_traffic.
        $wpdb->query('DROP TABLE IF EXISTS ' . $wpdb->prefix . 'bk_bot_stats');
        update_option(self::OPTION, self::VERSION, true);
    }
}
