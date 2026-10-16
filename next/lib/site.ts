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
  /** Public contacts as published on /contacts and /seller-contacts (owner to confirm, decision D4). */
  phone: '+380936089592',
  email: 'info@babykangaroo.com.ua',
  address: { locality: 'Одеса', street: 'вул. Героїв Крут, 13-Б', country: 'UA' },
  hours: { days: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'], opens: '09:00', closes: '18:00' },
  /** Statutory return window for goods of proper quality (/returns-exchanges). */
  returnDays: 14,
  /** Profiles that identify the shop (schema.org sameAs), e.g. the Instagram page once confirmed. */
  sameAs: [] as string[],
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
