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
  /** Public contacts as published on /contacts and /legal (owner-confirmed 2026-10-17). */
  phone: '+380936089592',
  phoneDisplay: '+380 93 608 95 92',
  email: 'shop@babykangaroo.shop',
  address: { locality: 'Одеса', street: 'вул. Героїв Крут, 13', postalCode: '65078', region: 'Одеська область', country: 'UA' },
  hours: { days: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'], opens: '09:00', closes: '18:00' },
  /** Seller identification required by the e-commerce law (ст. 7): registration address is also the actual residence. */
  seller: {
    name: 'ФОП Тунджа Озгюр Мурат',
    taxId: '2948823552',
    address: '65078, Одеська область, м. Одеса, вул. Героїв Крут, буд. 13',
    taxStatus: 'платник єдиного податку 3 групи, не є платником ПДВ',
    kved: '47.91, 47.59',
  },
  /** Nova Poshta branch in Odesa that receives returns; empty = sent with the confirmation of the return request. */
  returnBranch: '',
  /** Statutory return window for goods of proper quality (/legal#returns-exchanges). */
  returnDays: 14,
  /** Warranty in months from handover (or assembly) for all goods. */
  warrantyMonths: 12,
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
