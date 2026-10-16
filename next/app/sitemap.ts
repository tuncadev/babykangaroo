import type { MetadataRoute } from 'next';
import { getHomepage } from '@/lib/homepage';
import { flatCategories } from '@/lib/homepage-types';
import { productUrl } from '@/lib/product-url';
import { absoluteUrl } from '@/lib/site';
import info from '@/lib/content/info.json';
import legal from '@/lib/content/legal.json';

// Built from live WordPress data on request (catalog data is cached for 60 s), never at build time.
export const dynamic = 'force-dynamic';

/**
 * One sitemap: published products (with photos), categories and content pages. Drafts never appear: the data is
 * read without a preview token. Cart, checkout, account, wishlist and design templates are left out on purpose.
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
    ...[...Object.keys(info), ...Object.keys(legal)].map((slug) => ({
      url: absoluteUrl(`/${slug}`), changeFrequency: 'monthly' as const, priority: 0.4,
    })),
  ];
}
