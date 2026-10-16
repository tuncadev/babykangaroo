/**
 * One place for the storefront's public identity: canonical origin (SITE_URL; production https://babykangaroo.shop,
 * local https://kangaroo.local) and shop facts used by metadata, structured data, sitemaps, feeds and llms.txt.
 * Contact facts are filled in once the owner confirms them (SEO plan, decision D4).
 */
export const site = {
  name: 'BabyKangaroo',
  tagline: 'магазин дитячих меблів',
  brand: 'Viorina Deko',
  locale: 'uk_UA',
  language: 'uk',
  currency: 'UAH',
};

export function siteOrigin(): string {
  return (process.env.SITE_URL || 'https://babykangaroo.shop').replace(/\/+$/, '');
}

/** Absolute URL for a site path or a /media/… image; absolute URLs pass through. */
export function absoluteUrl(path: string): string {
  return /^https?:\/\//i.test(path) ? path : siteOrigin() + (path.startsWith('/') ? path : `/${path}`);
}
