import 'server-only';
import { getHomepage } from './homepage';
import { getVariants, type Variant } from './variants';
import type { Product } from './homepage-types';

/**
 * Published catalogue for machine readers (product feed, llms-full.txt): products without drafts, with their
 * variations grouped by product. Only public data; throws when WordPress is unavailable so no empty file is served.
 */
export async function publishedCatalog({ requireVariants = false } = {}): Promise<{ products: Product[]; variants: Map<number, Variant[]>; categories: Awaited<ReturnType<typeof getHomepage>>['categories'] }> {
  const [{ products, categories, unavailable }, variants] = await Promise.all([getHomepage(), getVariants(undefined, { required: requireVariants })]);
  if (unavailable) throw new Error('Catalog unavailable');
  const grouped = new Map<number, Variant[]>();
  for (const variant of variants) grouped.set(variant.productId, [...(grouped.get(variant.productId) ?? []), variant]);
  return { products: products.filter((product) => !product.draft), variants: grouped, categories };
}
