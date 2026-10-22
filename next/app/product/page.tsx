import { permanentRedirect, notFound } from 'next/navigation';
import { requireCatalog } from '@/lib/storefront-data';
import { productUrl } from '@/lib/product-url';
// Legacy `product.html?id=` links (next.config.ts redirects /product.html here with the query kept).
// No id → the catalog, without touching WordPress; a known id or slug → its canonical page; anything else → 404.
export default async function ProductEntry({ searchParams }: { searchParams: Promise<{ id?: string | string[] }> }) {
  const { id: raw } = await searchParams;
  const id = Array.isArray(raw) ? raw[0] : raw;
  if (!id) permanentRedirect('/catalog');
  const { products } = await requireCatalog();
  const product = products.find((item) => String(item.id) === id || item.slug === id);
  if (!product) notFound();
  permanentRedirect(productUrl(product));
}
