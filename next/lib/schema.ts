import type { Category, Product } from './homepage-types';
import type { Variant } from './variants';
import { variantImages } from './variant-images';
import { productUrl } from './product-url';
import { absoluteUrl, site, siteOrigin } from './site';
import { legalPath } from './legal';
import type { Business } from './business';

/**
 * schema.org builders for JSON-LD. Prices are the retail selling prices shown on the page (whole hryvnias);
 * nothing private (costs, supplier data) is ever read here.
 */
const ORG_ID = () => `${siteOrigin()}/#store`;
const SITE_ID = () => `${siteOrigin()}/#website`;

const availability = (status: string) => `https://schema.org/${status === 'outofstock' ? 'OutOfStock' : status === 'onbackorder' ? 'BackOrder' : 'InStock'}`;

type ReturnPolicy = ReturnType<typeof returnPolicy> | undefined;
const returnPolicy = (business: Business) => ({
  '@type': 'MerchantReturnPolicy', applicableCountry: site.country,
  returnPolicyCategory: 'https://schema.org/MerchantReturnFiniteReturnWindow',
  merchantReturnDays: business.returnDays, returnMethod: 'https://schema.org/ReturnByMail',
  merchantReturnLink: absoluteUrl(legalPath('returns-exchanges')),
});

/** The shop itself and the website, on every page; contact details only when WordPress answered (lib/business.ts). */
export function siteSchema(business: Business | null) {
  const contact = business ? {
    email: business.email,
    address: { '@type': 'PostalAddress', addressLocality: business.address.city, streetAddress: business.address.street, postalCode: business.address.postalCode, addressRegion: business.address.region, addressCountry: site.country },
    openingHoursSpecification: { '@type': 'OpeningHoursSpecification', dayOfWeek: business.hours.days, opens: business.hours.opens, closes: business.hours.closes },
    contactPoint: { '@type': 'ContactPoint', contactType: 'customer service', email: business.email, availableLanguage: ['uk'] },
    hasMerchantReturnPolicy: returnPolicy(business),
    ...(business.instagram ? { sameAs: [business.instagram] } : {}),
  } : {};
  return [{
    '@context': 'https://schema.org', '@type': 'OnlineStore', '@id': ORG_ID(),
    name: site.name, description: `${site.name} — ${site.tagline} ${site.brand}.`, url: absoluteUrl('/'),
    image: absoluteUrl('/opengraph-image.jpg'), logo: absoluteUrl('/icons/icon-512.png'), areaServed: { '@type': 'Country', name: 'Україна' }, currenciesAccepted: site.currency,
    ...contact,
  }, {
    '@context': 'https://schema.org', '@type': 'WebSite', '@id': SITE_ID(),
    name: site.name, url: absoluteUrl('/'), inLanguage: site.language, publisher: { '@id': ORG_ID() },
  }];
}

/** Breadcrumb trail; the last item is the current page. */
export function breadcrumbSchema(items: { name: string; path: string }[]) {
  return {
    '@context': 'https://schema.org', '@type': 'BreadcrumbList',
    itemListElement: items.map((item, i) => ({ '@type': 'ListItem', position: i + 1, name: item.name, item: absoluteUrl(item.path) })),
  };
}

/** Category chain from the top level down to `category`. */
export function categoryTrail(category: Category, all: Category[]): Category[] {
  const byId = new Map(all.map((item) => [item.id, item]));
  const trail: Category[] = [];
  for (let node: Category | undefined = category; node; node = byId.get(node.parent)) trail.unshift(node);
  return trail;
}

/**
 * The name a category page shows and is titled by. A series subcategory named only in Latin («Drive», «Elit»)
 * gets its parent in front («Комоди Drive», «Ліжка-машинки Elit»), so pages of the same series differ.
 * A Cyrillic name already says what the furniture is («Комоди», «Стіл BED-ROOM») and stays as it is.
 */
export function categoryLabel(category: Category, all: Category[]): string {
  const parent = all.find((item) => item.id === category.parent);
  return parent && !/\p{Script=Cyrillic}/u.test(category.name) ? `${parent.name} ${category.name}` : category.name;
}

/**
 * A product's breadcrumb crumbs: Головна / Каталог / its deepest category chain / the product.
 * The deepest of the product's categories wins, preferring those under its main top-level group (`product.category`);
 * on a tie the first in `categoryIds`. Category crumbs carry categoryLabel() names, like the category pages' headings.
 */
export function productBreadcrumbs(product: Product, all: Category[]): { name: string; path: string }[] {
  const trails = product.categoryIds.map((id) => all.find((item) => item.id === id)).filter((item): item is Category => !!item).map((item) => categoryTrail(item, all));
  const main = trails.filter((trail) => trail[0]?.slug === product.category);
  const trail = (main.length ? main : trails).reduce<Category[]>((best, item) => (item.length > best.length ? item : best), []);
  return [
    { name: 'Головна', path: '/' }, { name: 'Каталог', path: '/catalog' },
    ...trail.map((item) => ({ name: categoryLabel(item, all), path: item.url })),
    { name: product.name, path: productUrl(product) },
  ];
}

/** Ukrainian attribute names mapped to schema.org properties for variant differences. */
function variantProperty(name: string): 'color' | 'size' | 'material' | undefined {
  const label = name.toLowerCase();
  if (label.includes('колір') || label.includes('color')) return 'color';
  if (label.includes('розмір') || label.includes('size')) return 'size';
  if (label.includes('матеріал')) return 'material';
  return undefined;
}

function offer(price: number, status: string, url: string, policy: ReturnPolicy) {
  return {
    '@type': 'Offer', url, price, priceCurrency: site.currency, availability: availability(status),
    itemCondition: 'https://schema.org/NewCondition', seller: { '@id': ORG_ID() }, ...(policy ? { hasMerchantReturnPolicy: policy } : {}),
  };
}

/**
 * Product, or ProductGroup with its variations when they are known. Each variant's offer links to the product page
 * with ?v=<variation id>, which preselects that variation's options (components/commerce/PurchaseForm.tsx);
 * the canonical URL stays the clean product URL.
 */
export function productSchema(product: Product, variants: Variant[], business: Business | null) {
  const policy = business ? returnPolicy(business) : undefined;
  const url = absoluteUrl(productUrl(product));
  const images = [...new Set([product.image, ...product.gallery].filter(Boolean))].map(absoluteUrl);
  const base = {
    '@context': 'https://schema.org', name: product.name, url, image: images,
    description: product.description || product.excerpt || undefined,
    brand: { '@type': 'Brand', name: site.brand }, category: product.categoryLabel || undefined,
    ...(product.sku ? { sku: product.sku } : {}),
    additionalProperty: product.attributes.filter((attribute) => attribute.values.length)
      .map((attribute) => ({ '@type': 'PropertyValue', name: attribute.name, value: attribute.values.join(', ') })),
  };
  if (product.variable && variants.length) {
    const varies = [...new Set(variants.flatMap((variant) => variant.attributes.map((attribute) => variantProperty(attribute.name)).filter(Boolean)))];
    return {
      ...base, '@type': 'ProductGroup', productGroupID: product.sku || String(product.id),
      ...(varies.length ? { variesBy: varies.map((property) => `https://schema.org/${property}`) } : {}),
      hasVariant: variants.map((variant) => {
        const properties = Object.fromEntries(variant.attributes.flatMap((attribute) => {
          const property = variantProperty(attribute.name);
          return property ? [[property, attribute.value]] : [];
        }));
        return {
          '@type': 'Product', name: [product.name, ...variant.attributes.map((attribute) => attribute.value)].join(' — '),
          ...(variant.sku ? { sku: variant.sku } : {}), ...(variantImages(variant).length ? { image: variantImages(variant).map(absoluteUrl) } : {}),
          brand: { '@type': 'Brand', name: site.brand }, ...properties,
          offers: offer(variant.price, variant.stockStatus, `${url}?v=${variant.id}`, policy),
        };
      }),
    };
  }
  if (product.price === null) return { ...base, '@type': 'Product' };
  const offers = product.variable && product.priceMax !== null && product.priceMax !== product.price
    ? { '@type': 'AggregateOffer', url, lowPrice: product.price, highPrice: product.priceMax, priceCurrency: site.currency, availability: availability(product.stockStatus), seller: { '@id': ORG_ID() } }
    : offer(product.price, product.stockStatus, url, policy);
  return { ...base, '@type': 'Product', offers };
}

/** A category or the whole catalogue as a list of its products. */
export function collectionSchema(name: string, path: string, description: string, products: Product[]) {
  return {
    '@context': 'https://schema.org', '@type': 'CollectionPage', name, url: absoluteUrl(path), description: description || undefined,
    isPartOf: { '@id': SITE_ID() }, inLanguage: site.language,
    mainEntity: {
      '@type': 'ItemList', numberOfItems: products.length,
      itemListElement: products.map((product, i) => ({ '@type': 'ListItem', position: i + 1, url: absoluteUrl(productUrl(product)), name: product.name })),
    },
  };
}

/** Question and answer pairs (the FAQ page). */
export function faqSchema(items: { question: string; answer: string }[]) {
  return {
    '@context': 'https://schema.org', '@type': 'FAQPage',
    mainEntity: items.map((item) => ({ '@type': 'Question', name: item.question, acceptedAnswer: { '@type': 'Answer', text: item.answer } })),
  };
}
