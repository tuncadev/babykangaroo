/**
 * One place for the storefront's public identity: canonical origin (SITE_URL; production https://babykangaroo.shop,
 * local https://kangaroo.local) and shop facts used by metadata, structured data, sitemaps, feeds and llms.txt.
 */
export const site = {
  name: 'BabyKangaroo',
  tagline: 'магазин дитячих меблів',
  brand: 'Viorina Deko',
  locale: 'uk_UA',
  language: 'uk',
  currency: 'UAH',
  country: 'UA',
  // Contacts, seller details, hours, returns and warranty are edited in WordPress → «Дані магазину» (lib/business.ts).
  /** IndexNow key (public by design: served at /indexnow-key.txt so Bing and others can verify submissions). */
  indexNowKey: '3d71fefa70e17243dc07da1511e6e3ab',
};

export function siteOrigin(): string {
  return (process.env.SITE_URL || 'https://babykangaroo.shop').replace(/\/+$/, '');
}

/** Absolute URL for a site path or a /media/… image; absolute URLs pass through. */
export function absoluteUrl(path: string): string {
  return /^https?:\/\//i.test(path) ? path : siteOrigin() + (path.startsWith('/') ? path : `/${path}`);
}
