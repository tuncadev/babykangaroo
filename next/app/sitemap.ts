import type { MetadataRoute } from 'next';
import { getHomepage } from '@/lib/homepage';
import { flatCategories } from '@/lib/homepage-types';
import { productUrl } from '@/lib/product-url';
import { absoluteUrl } from '@/lib/site';
import info from '@/lib/content/info.json';

// Built from live WordPress data on request (catalog data is cached for 60 s), never at build time.
export const dynamic = 'force-dynamic';

/**
 * One sitemap: published products (with photos), categories and content pages (info pages, contacts, legal). Drafts
 * never appear: the data is read without a preview token. Cart, checkout, account, wishlist and design templates are
 * left out on purpose (noindex and disallowed in robots.ts), as are /product (a redirect to the canonical product URL),
 * /404 and the non-HTML routes (API, feeds, llms.txt, media). Next always writes <image:image> before <lastmod>; Google
 * accepts that order and the serializer has no option to change it.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const { products, categories, unavailable } = await getHomepage();
  // An outage must not publish an empty catalogue: fail so crawlers keep the previous sitemap.
  if (unavailable) throw new Error('Catalog unavailable');
  const date = (value: string) => (value ? new Date(value) : undefined);
  const latest = products.reduce((max, product) => (product.modified > max ? product.modified : max), '');
  return [
    { url: absoluteUrl('/'), lastModified: date(latest), changeFrequency: 'daily', priority: 1 },
    { url: absoluteUrl('/catalog'), lastModified: date(latest), changeFrequency: 'daily', priority: 0.9 },
    ...flatCategories(categories).map((category) => ({
      url: absoluteUrl(category.url), lastModified: date(category.modified), changeFrequency: 'weekly' as const, priority: 0.8,
      ...(category.image ? { images: [absoluteUrl(category.image)] } : {}),
    })),
    ...products.map((product) => ({
      url: absoluteUrl(productUrl(product)), lastModified: date(product.modified), changeFrequency: 'weekly' as const, priority: 0.7,
      images: [...new Set([product.image, ...product.gallery].filter(Boolean))].map(absoluteUrl),
    })),
    // Contacts share the info pages' monthly/0.4: all content pages rank equally below the catalogue.
    ...[...Object.keys(info), 'contacts', 'legal'].map((slug) => ({
      url: absoluteUrl(`/${slug}`), changeFrequency: 'monthly' as const, priority: 0.4,
    })),
  ];
}
