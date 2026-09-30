import { redirect, notFound } from 'next/navigation';
import { getStorefrontData } from '@/lib/storefront-data';
import { productUrl } from '@/lib/product-url';
export default async function ProductEntry({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const { id } = await searchParams;
  const { products, unavailable } = await getStorefrontData();
  if (unavailable) throw new Error('Каталог тимчасово недоступний. Спробуйте пізніше.');
  const product = id ? products.find((item) => String(item.id) === id || item.slug === id) : products[0];
  if (!product) notFound();
  redirect(productUrl(product));
}
