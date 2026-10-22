import { catalogCategory, categoryFacts } from '@/components/catalog/CatalogRoute';
import { requireCatalog } from '@/lib/storefront-data';
import { categoryShareCard, shareSlug } from '@/lib/share-cards';
import { shareCardResponse } from '@/lib/share-image';
import { categoryProducts } from '@/lib/catalog-facets';

/** Share card of a catalogue category: /og/category/<slug>.jpg (og:image of /catalog/<slug>, lib/share-cards.ts). */
// Cached like the pages (ISR, CATALOG_REVALIDATE; must stay a literal). A WordPress outage throws (500, not cached).
export const revalidate = 600;
export async function generateStaticParams() { return []; }

export async function GET(_request: Request, { params }: { params: Promise<{ file: string }> }) {
  const slug = shareSlug((await params).file);
  const category = slug ? await catalogCategory(slug) : undefined;
  if (!category) return shareCardResponse(undefined);
  const [{ label, count }, data] = await Promise.all([categoryFacts(category), requireCatalog()]);
  const products = categoryProducts(data.products, data.categories, category);
  return shareCardResponse(categoryShareCard(category, label, count, products));
}
