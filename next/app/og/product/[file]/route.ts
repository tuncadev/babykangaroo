import { requireCatalog } from '@/lib/storefront-data';
import { productShareCard, sameSlug, shareSlug } from '@/lib/share-cards';
import { shareCardResponse } from '@/lib/share-image';

/** Share card of a published product: /og/product/<slug>.jpg (og:image of the product page, lib/share-cards.ts). */
// Cached like the pages (ISR, CATALOG_REVALIDATE; must stay a literal). A WordPress outage throws (500, not cached).
export const revalidate = 600;
export async function generateStaticParams() { return []; }

export async function GET(_request: Request, { params }: { params: Promise<{ file: string }> }) {
  const slug = shareSlug((await params).file);
  const data = await requireCatalog();
  const product = slug ? data.products.find((item) => !item.draft && sameSlug(item.slug, slug)) : undefined;
  return shareCardResponse(product && productShareCard(product));
}
