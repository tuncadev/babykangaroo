import type { MetadataRoute } from 'next';
import { indexingAllowed } from '@/lib/indexing';
import { siteOrigin } from '@/lib/site';

// Read at request time, so switching STOREFRONT_INDEXING needs no new build.
export const dynamic = 'force-dynamic';

/** Private and transactional pages, closed to every crawler. */
const PRIVATE = ['/account', '/order', '/cart', '/checkout', '/wishlist', '/api/', '/cta-templates', '/product-section-templates-responsive'];

/**
 * Bot policy (owner decisions D1–D3, 2026-10-16): search engines, AI search and AI training crawlers and link-preview
 * fetchers are welcome; YandexBot (sanctioned in Ukraine) and Bytespider are blocked. Named groups repeat the private
 * paths because a crawler follows only its most specific group. The adm.tools panel's managed robots block must stay
 * off, or its rules are prepended to this file.
 */
const WELCOME = [
  'Googlebot', 'Bingbot', 'Applebot', 'DuckDuckBot',
  'OAI-SearchBot', 'ChatGPT-User', 'Claude-SearchBot', 'Claude-User', 'PerplexityBot', 'Perplexity-User',
  'GPTBot', 'ClaudeBot', 'Google-Extended', 'Applebot-Extended', 'meta-externalagent', 'CCBot',
  'facebookexternalhit', 'meta-externalfetcher', 'TelegramBot', 'Viber',
];
const BLOCKED = ['YandexBot', 'Yandex', 'Bytespider'];

export default function robots(): MetadataRoute.Robots {
  if (!indexingAllowed()) return { rules: { userAgent: '*', disallow: '/' } };
  return {
    rules: [
      { userAgent: WELCOME, allow: '/', disallow: PRIVATE },
      { userAgent: BLOCKED, disallow: '/' },
      { userAgent: '*', allow: '/', disallow: PRIVATE },
    ],
    sitemap: `${siteOrigin()}/sitemap.xml`,
  };
}
